const { test, mock } = require('node:test');
const assert = require('node:assert');
const Patient = require('../models/Patient');
const Scan = require('../models/Scan');
const Report = require('../models/Report');
const { getScans } = require('../controllers/scanController');
const { getReports } = require('../controllers/reportController');

// Stands in for a mongoose query: chainable, and resolves to no documents.
const emptyQuery = () => {
  const q = Promise.resolve([]);
  for (const m of ['populate', 'skip', 'limit', 'sort']) q[m] = () => q;
  return q;
};

for (const [name, Model, handler] of [['scans', Scan, getScans], ['reports', Report, getReports]]) {
  for (const role of ['doctor', 'clinic_admin', 'admin']) {
    test(`${name} search as ${role} has the right clinic scope`, async (t) => {
      t.after(() => mock.restoreAll());
      for (const M of [Patient, Scan, Report]) mock.method(M, 'find', emptyQuery);
      const count = mock.method(Model, 'countDocuments', async () => 0);

      const res = { status() { return this; }, json() {} };
      await handler(
        { query: { search: 'chest' }, user: { role, clinic: 'clinicA' } },
        res,
        (err) => { throw err; }
      );

      const listFilter = Model.find.mock.calls.at(-1).arguments[0];
      for (const filter of [listFilter, count.mock.calls[0].arguments[0]]) {
        assert.equal(filter.clinic, role === 'admin' ? undefined : 'clinicA');
        assert.ok(filter.$or.length, 'search terms still applied');
      }
    });
  }
}
