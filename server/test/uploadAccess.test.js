const { test, mock, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';

const User = require('../models/User');
const Patient = require('../models/Patient');
const Scan = require('../models/Scan');
const Report = require('../models/Report');
const { uploadScan } = require('../controllers/scanController');

const uploads = path.join(__dirname, '..', '..', 'uploads');
const imagePath = `/uploads/images/access-test-${process.pid}.png`;
const pdfPath = `/uploads/pdfs/access-test-${process.pid}.pdf`;
const unlistedPath = `/uploads/images/access-test-unlisted-${process.pid}.png`;
const onDisk = (p) => path.join(uploads, '..', p);

const users = {
  doctorA: { role: 'doctor', clinic: 'clinicA' },
  doctorB: { role: 'doctor', clinic: 'clinicB' },
  patientA: { role: 'patient', clinic: 'clinicA' },
  admin: { role: 'admin' },
};
let server;

const get = (p, user) => fetch(`http://127.0.0.1:${server.address().port}${p}`, {
  headers: user ? { Authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}` } : {},
});

before(async () => {
  for (const p of [imagePath, pdfPath, unlistedPath]) {
    fs.mkdirSync(path.dirname(onDisk(p)), { recursive: true });
    fs.writeFileSync(onDisk(p), 'file');
  }
  mock.method(User, 'findById', (id) => ({ select: async () => users[id] }));
  // Both files belong to clinic A.
  const owned = (filter) => !('clinic' in filter) || filter.clinic === 'clinicA';
  mock.method(Scan, 'exists', async (f) => owned(f) && f.$or.some(c => Object.values(c)[0] === imagePath));
  mock.method(Report, 'exists', async (f) => owned(f) && f.pdfPath === pdfPath);

  const app = express();
  app.use('/uploads', require('../routes/uploadRoutes'));
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
});

after(() => {
  server.close();
  for (const p of [imagePath, pdfPath, unlistedPath]) fs.rmSync(onDisk(p), { force: true });
  mock.restoreAll();
});

for (const [kind, file] of [['scan image', imagePath], ['report PDF', pdfPath]]) {
  for (const [user, status] of [[undefined, 401], ['doctorA', 200], ['doctorB', 404], ['patientA', 403], ['admin', 200]]) {
    test(`${kind} requested by ${user || 'anonymous'} gives ${status}`, async () => {
      assert.equal((await get(file, user)).status, status);
    });
  }
}

test('a file with no scan or report is not served', async () => {
  assert.equal((await get(unlistedPath, 'doctorA')).status, 404);
});

for (const [label, found, status] of [['another clinic', null, 404], ['own clinic', { _id: 'p1' }, 201]]) {
  test(`uploading a scan for a patient of ${label} gives ${status}`, async (t) => {
    const tmp = path.join(os.tmpdir(), `scan-${process.pid}-${status}.png`);
    fs.writeFileSync(tmp, 'x');
    t.after(() => fs.rmSync(tmp, { force: true }));
    const exists = mock.method(Patient, 'exists', async () => found);
    const create = mock.method(Scan, 'create', async (doc) => doc);

    const res = { status(s) { this.code = s; return this; }, json() {} };
    await uploadScan({
      files: [{ path: tmp, filename: 'x.png' }],
      body: { patientId: 'p1', imageType: 'xray', bodyPart: 'chest' },
      user: { id: 'u1', clinic: 'clinicA' },
    }, res, (err) => { throw err; });

    assert.equal(res.code, status);
    assert.deepEqual(exists.mock.calls[0].arguments[0], { _id: 'p1', clinic: 'clinicA' });
    assert.equal(create.mock.callCount(), found ? 1 : 0);
    assert.equal(fs.existsSync(tmp), !!found, 'rejected files are removed');
  });
}
