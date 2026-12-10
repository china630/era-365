"use strict";

// Classic Node resolution ignores package.json "exports". This file is that fallback.
module.exports = require("../dist/secrets/index.js");
