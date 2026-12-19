// The only place that reads the system time. Tests replace it with jest.spyOn(clock, 'now').
// Always call it as clock.now(); never destructure.
module.exports = { now: () => new Date() };
