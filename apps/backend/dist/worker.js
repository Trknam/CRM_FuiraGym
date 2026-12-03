"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const cloudflare_node_1 = require("cloudflare:node");
const server_1 = require("./server");
// Express runs on Cloudflare Workers through Cloudflare's Node HTTP bridge.
// The port is a Worker-local routing key, not an exposed network port.
server_1.app.listen(4000);
exports.default = (0, cloudflare_node_1.httpServerHandler)({ port: 4000 });
