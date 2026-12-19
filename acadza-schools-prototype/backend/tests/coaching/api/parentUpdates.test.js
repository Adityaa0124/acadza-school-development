const request = require('supertest');
const { createApp } = require('../../../coaching/app');
const { connectTestDb, clearDb, closeTestDb } = require('../helpers/db');
const { authHeader } = require('../helpers/auth');
const f = require('../helpers/factories');
const clock = require('../../../coaching/utils/clock');
const { AttendanceSession, Test, Student, MessageLog } = require('../../../coaching/models');
let app;
beforeAll(async () => { await connectTestDb(); app = createApp(); });
beforeEach(async () => { jest.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-17T06:30:00.000Z')); await f.makeSettings(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDb(); });
afterAll(async () => { await closeTestDb(); });
const get = (u, batch, week = '') => request(app).get(`/api/v1/parent-updates/weekly?batchId=${batch}${week ? `&weekStart=${week}` : ''}`).set(authHeader(u));
test('weekly preview builds texts from all sessions and tests', async () => {
 const w = await f.makeTeachingSetup();
 await f.makeSession(w.JEE1, '2026-12-14', [[w.aarav,'P'],[w.diya,'A'],[w.kabir,'L']], w.tA);
 await f.makeSession(w.JEE1, '2026-12-16', [[w.aarav,'P'],[w.diya,'P'],[w.kabir,'P'],[w.ishaan,'P']], w.tA);
 await f.makeSyllabus(w.JEE1, '2026-12-14', 'Quadratic equations; sequences and series', w.tA, 'Revise at home');
 await f.makeTest(w.JEE1, w.tA, { marks: [[w.aarav,86],[w.diya,91],[w.kabir,null]] });
 await f.makeTest(w.NEET1, w.tB, { name:'Unit Test 99', subject:'Physics', date:'2026-12-15', maxMarks:50, marks:[[w.aarav,40]] });
 await Student.updateOne({ _id:w.diya._id }, { parentWhatsapp:'9876500099' });
 const r = await get(w.sA,w.JEE1._id); expect(r.status).toBe(200);
 expect(r.body.data.week).toEqual({start:'2026-12-14',end:'2026-12-20'});
 expect(r.body.data.counts).toEqual({total:4,sent:0,failed:0,notSent:4});
 const [a,d,i,k] = r.body.data.items; expect([a.name,d.name,i.name,k.name]).toEqual(['Aarav Sharma','Diya Verma','Ishaan Gupta','Kabir Singh']);
 expect(a.text).toBe("Weekly update from Test Coaching\nStudent: Aarav Sharma (JEE Batch 1)\nWeek: 14/12/2026 to 20/12/2026\n\nClasses attended: 2 of 2\nSyllabus covered: Quadratic equations; sequences and series\nTeacher's note: Revise at home\nTests:\n- Unit Test 04, Mathematics, 14/12/2026: 86/100 (86%)\n- Unit Test 99, Physics, 15/12/2026: 40/50 (80%)");
 expect(a.to).toBe('9876500001'); expect(a.link).toMatch(/^https:\/\/wa.me\/919876500001\?text=Weekly%20update/); expect(d.to).toBe('9876500099');
 expect(d.text).toContain('Classes attended: 1 of 2'); expect(i.text).toContain('Classes attended: 1 of 1'); expect(i.text).toContain('Tests: no tests this week'); expect(k.text).toContain('Classes attended: 2 of 2 (1 late)'); expect(k.text).toContain('14/12/2026: absent');
 const old = await get(w.sA,w.JEE1._id,'2026-11-30'); expect(old.body.data.items).toHaveLength(3); for (const x of old.body.data.items) { expect(x.text).toContain('Classes attended: no classes were marked this week'); expect(x.text).toContain('Syllabus covered: not entered this week'); expect(x.text).toContain('Tests: no tests this week'); }
});
test('week validation and scope', async () => { const w=await f.makeTeachingSetup(); const id=w.JEE1._id;
 expect((await get(w.sA,id,'2026-12-15')).body.code).toBe('NOT_A_MONDAY'); expect((await get(w.sA,id,'2026-12-21')).body.code).toBe('DATE_IN_FUTURE'); expect((await get(w.sA,id,'2026-10-05')).status).toBe(200); expect((await get(w.sA,id,'2026-02-30')).status).toBe(400);
 expect((await get(w.sB,id)).status).toBe(404); expect((await get(w.tA,id)).status).toBe(403); expect((await get(w.owner,id)).status).toBe(200); expect((await get(w.owner,'000000000000000000000000')).status).toBe(404);
});
test('queries attendance and tests once for 40 students', async () => { const w=await f.makeTeachingSetup(); for(let n=0;n<36;n++) await f.makeAdmittedStudent(w.JEE1,{name:`Student ${n}`}); const a=jest.spyOn(AttendanceSession,'find'); const t=jest.spyOn(Test,'find'); expect((await get(w.sA,w.JEE1._id)).status).toBe(200); expect(a).toHaveBeenCalledTimes(1); expect(t).toHaveBeenCalledTimes(1); });

test('transferred student does not expose a previous centre log', async () => {
 const w = await f.makeTeachingSetup();
 await MessageLog.create({ kind:'weekly', studentId:w.aarav._id, batchId:w.JEE1._id, centreId:w.A._id, period:'2026-12-14', channel:'whatsapp_manual', to:'9876500001', text:'Update', status:'failed', note:'Private old note', actor:w.sA._id, at:new Date() });
 await Student.updateOne({ _id:w.aarav._id }, { batchId:w.NEET1._id, centreId:w.B._id });
 expect((await get(w.sA,w.NEET1._id)).status).toBe(404);
 for (const user of [w.sB, w.owner]) {
  const r = await get(user,w.NEET1._id);
  expect(r.status).toBe(200);
  expect(r.body.data.items.find(x => x.name === 'Aarav Sharma').lastLog).toBeNull();
  expect(JSON.stringify(r.body)).not.toContain('Private old note');
 }
});
