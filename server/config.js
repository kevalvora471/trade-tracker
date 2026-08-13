const path = require('path');

module.exports = {
  PORT: process.env.PORT || 5000,

  // File timestamps are parsed as if they were in this timezone, then shifted
  // into TARGET_TZ before grouping into days/weeks/months.
  SOURCE_TZ: process.env.SOURCE_TZ || 'Asia/Kolkata',
  TARGET_TZ: process.env.TARGET_TZ || 'Asia/Kolkata',

  // Binary-options candle bucketing: trades are merged per candle.
  // A trade with seconds > CANDLE_CUTOFF_SECONDS in its open/close time is
  // rounded up to the next minute boundary.
  CANDLE_SECONDS: 60,
  CANDLE_CUTOFF_SECONDS: 30,

  DATA_FILE: path.join(__dirname, '..', 'data', 'trades.json'),
  MAX_UPLOAD_MB: 10,
};
