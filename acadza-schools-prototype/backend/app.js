// app.js

var dotenv = require("dotenv");
dotenv.config({ quiet: true });

const express = require("express");
var cors = require("cors");
var mongoose = require("mongoose");

var user = require("./routes/user"); // Imports routes for the user
var admin = require("./routes/admin"); // Imports routes for admin
var lead = require("./routes/lead"); // Imports routes for admissions leads

var app = express();

// PRODUCT=school|coaching|both (default both): which modules this one deployment serves.
// /user (sign-in) and /health are always on; /admin* is the school module; /coaching/api/v1 the coaching module.
var PRODUCT = (process.env.PRODUCT || "both").toLowerCase();
var schoolOn = PRODUCT !== "coaching";
var coachingOn = PRODUCT !== "school";

// Coaching module (backend/coaching): its own sub-app with helmet, CORS, 100 kb body limit, 404 and
// error shape, mounted before the school middleware so neither side's parsers or errors touch the
// other. Same mongoose connection. If its config is invalid the school app still runs without it.
if (coachingOn) {
  try {
    require("./coaching/config/env").assertConfig(require("./coaching/config/env").getConfig());
    app.use("/coaching/api/v1", require("./coaching")());
    app.locals.coachingMounted = true; // lets /user/login fall back to coaching_users
  } catch (err) {
    console.error(`\n*** Coaching module NOT mounted: ${err.message}\n*** Set JWT_SECRET (or a TOKEN_SECRET) of at least 32 characters in backend/.env.\n`);
  }
}

// Express 5 defaults differ from Express 4 in two ways the school controllers rely on: keep the
// Express 4 behaviour (nested ?a[b]=1 query parsing, and req.body = {} when no parser ran).
app.set("query parser", "extended");

app.use(cors());
app.use(express.json({ extended: true, limit: "50mb" }));
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => { if (req.body === undefined) req.body = {}; next(); });

// Set up mongoose connection
var mongoDBURI = process.env.MONGO_DEV_URI;
// Mongoose 9: the old useNewUrlParser/useUnifiedTopology/useFindAndModify/useCreateIndex options are gone (always on).
mongoose.connect(mongoDBURI).then(() => {
  if (!app.locals.coachingMounted) return;
  // Builds collections and indexes for the 15 coaching_* models only; school collections are not touched.
  require("./coaching/config/db").syncCoachingIndexes()
    .catch((err) => console.error("Coaching index sync failed:", err.message));
});
var db = mongoose.connection;
db.on("error", console.error.bind(console, "MongoDB connection error:"));
db.once("open", () => console.log("MongoDB connected"));

app.use("/user", user);
if (schoolOn) {
  app.use("/admin", admin);
  app.use("/admin/leads", lead);
}

app.get("/health", (req, res) => res.json({ ok: true }));

// Nothing below this line matched a route.
app.use((req, res) => res.status(404).json({ message: "Not found" }));

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

module.exports = app;
