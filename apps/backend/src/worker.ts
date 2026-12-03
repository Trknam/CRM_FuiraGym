import { httpServerHandler } from "cloudflare:node";
import { app } from "./server";

// Express runs on Cloudflare Workers through Cloudflare's Node HTTP bridge.
// The port is a Worker-local routing key, not an exposed network port.
app.listen(4000);

export default httpServerHandler({ port: 4000 });