// Tokens say which product they belong to. School routes never accept a coaching token.
const isCoachingToken = (decoded) => Boolean(decoded) && decoded.orgType === "coaching";
module.exports = { isCoachingToken };
