import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tailorPlan, applyProposal, hardFilters, yearsShown } from '../dist/resume-tailor.js';
import { sampleResume, normalize, toPlainText, visibleSections } from '../dist/resume-model.js';

const AD = `Senior Product Designer — Fintech payments

We're looking for a Senior Product Designer to lead design for our payments platform.

What you'll do
- Own end-to-end design for onboarding and payments flows, from research to launch
- Run usability testing and customer interviews, and turn findings into clear design decisions
- Contribute to and maintain our design system in Figma
- Partner with engineering on accessibility (WCAG 2.2) and front-end quality
- Use data (Amplitude, SQL) to measure the impact of design changes
- Write JavaScript prototypes

What you bring
- 6+ years of product design experience in B2B SaaS
- Bachelor's degree in design or a related field
- Experience with design systems and accessibility
- Must be authorized to work in the US; hybrid, 2 days a week in Austin`;

const mine = () => { const r = sampleResume(); r.work[0].highlights.push('Wrote JS prototypes to test risky flows with customers'); r.skills[1].keywords.push('JS'); return normalize(r); };

test('the plan proposes changes and never invents text', () => {
  const plan = tailorPlan(mine(), AD);
  const kinds = plan.proposals.map((p) => p.kind);
  assert.ok(kinds.includes('skill'), 'asks about a missing skill');
  assert.ok(plan.proposals.find((p) => p.kind === 'skill' && /accessibility/i.test(p.term)));
  assert.ok(plan.proposals.filter((p) => p.kind === 'skill').every((p) => p.confirm));
  const word = plan.proposals.find((p) => p.kind === 'wording');
  assert.equal(word.from, 'js'); assert.equal(word.to, 'JavaScript');
  assert.ok(kinds.includes('skills-order'));
  assert.ok(!kinds.includes('title'), 'the title already matches');
  assert.ok(!kinds.includes('trim'), 'one page: nothing to trim');
});

test('filters the ad sets are listed, with the years the resume shows', () => {
  const labels = hardFilters(AD).map((f) => f.label);
  assert.deepEqual(labels.sort(), ['Degree', 'Place', 'Right to work', 'Years']);
  assert.ok(yearsShown(mine(), new Date('2026-12-01')) > 9);
  const years = tailorPlan(mine(), AD).filters.find((f) => f.label === 'Years');
  assert.match(years.yours, /about \d/);
});

test('accepted changes raise the match and keep every fact', () => {
  let resume = mine();
  const before = tailorPlan(resume, AD);
  for (const p of before.proposals.filter((p) => p.safe)) resume = applyProposal(resume, p);
  resume = applyProposal(resume, before.proposals.find((p) => p.kind === 'skill' && /accessibility/i.test(p.term)));
  const after = tailorPlan(resume, AD);
  assert.ok(after.percent > before.percent, before.percent + ' → ' + after.percent);
  const text = toPlainText(resume);
  assert.match(text, /JavaScript prototypes/); assert.doesNotMatch(text, /\bJS\b/);
  assert.match(text, /Accessibility/i);
  // Same bullets as before, only reordered and reworded.
  assert.equal(resume.work[0].highlights.length, mine().work[0].highlights.length);
  assert.ok(!after.proposals.some((p) => p.kind === 'wording' || p.kind === 'skills-order'), 'nothing left to redo');
});

test('bullets that match the ad move to the top of their job', () => {
  const r = mine(); r.work[0].highlights = ['Organised the team offsite', 'Ran usability testing and customer interviews every month', 'Maintained the design system in Figma'];
  const plan = tailorPlan(r, AD), order = plan.proposals.find((p) => p.kind === 'order' && p.index === 0);
  assert.ok(order);
  const done = applyProposal(r, order);
  assert.equal(done.work[0].highlights.at(-1), 'Organised the team offsite');
});

test('over a page, off-topic bullets are switched off, not deleted', () => {
  const r = mine(); r.work[1].highlights = ['Led design for a patient scheduling app', 'Planned the summer party', 'Ordered snacks for the office', 'Ran usability testing with clinics'];
  const plan = tailorPlan(r, AD, { pages: 2 }), trim = plan.proposals.find((p) => p.kind === 'trim');
  assert.ok(trim && trim.bullets.includes('Planned the summer party'));
  const done = applyProposal(r, trim);
  assert.equal(done.work[1].highlights.length, 4, 'still stored');
  const printed = visibleSections(done).find((s) => s.key === 'work').items[1].highlights;
  assert.ok(!printed.includes('Planned the summer party'));
  assert.ok(printed.length >= 2);
});

test('terms marked not true are never proposed', () => {
  const plan = tailorPlan(mine(), AD);
  const skill = plan.proposals.find((p) => p.kind === 'skill');
  const again = tailorPlan(mine(), AD, { ignored: [skill.termKey] });
  assert.ok(!again.proposals.some((p) => p.id === skill.id));
});
