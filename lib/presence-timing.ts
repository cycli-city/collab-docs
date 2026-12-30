/** How often an open editor checks in, shared by the browser and the server. */
export const HEARTBEAT_SECONDS = 5;
/** Missing three check-ins in a row counts as gone (a closed laptop, a lost connection). */
export const PRESENCE_TIMEOUT_SECONDS = 20;
