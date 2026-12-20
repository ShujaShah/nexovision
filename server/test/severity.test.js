const { test } = require('node:test');
const assert = require('node:assert');
const Report = require('../models/Report');
const { parseMedGemmaResponse } = require('../services/ollamaService');

for (const [suffix, expected] of [
  ['(Severity: normal)', 'normal'],
  ['(Severity: Severe)', 'severe'],
  ['', 'needs review'],
  ['(Severity: very bad)', 'needs review'],
  ['(Severity: normal|mild|moderate|severe|critical)', 'needs review'],
]) {
  test(`severity "${suffix}" is saved as ${expected}`, () => {
    const structuredFindings = parseMedGemmaResponse(`FINDINGS:\n- Left lung: Large mass ${suffix}`);
    assert.equal(structuredFindings.findings[0].severity, expected);
    const error = new Report({ structuredFindings }).validateSync();
    assert.equal(error.errors['structuredFindings.findings.0.severity'], undefined);
  });
}
