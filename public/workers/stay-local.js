// Keeps a worker from sending anything anywhere but its own origin. Call it before any library code runs.

// Nothing here needs these. A nested worker would start without this guard.
const CLOSED = ['WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'Worker', 'SharedWorker', 'FontFace'];

function closed() {
  throw new TypeError('blocked: this worker opens no connections');
}

export function stayLocal(scope) {
  const { fetch, location: { href, origin } } = scope;
  const { open } = scope.XMLHttpRequest.prototype;

  function check(address) {
    const url = new URL(address, href);
    // A blob: address carries the origin that made it. A data: address goes nowhere.
    if (url.origin !== origin && url.protocol !== 'data:') throw new TypeError(`blocked: ${url.origin} is not this game`);
  }

  // Async, so that a refusal is a failed request and not an exception in the caller.
  scope.fetch = async (input, options) => {
    check(input.url ?? input);
    return fetch.call(scope, input, options);
  };
  scope.XMLHttpRequest.prototype.open = function (method, address, ...rest) {
    check(address);
    return open.call(this, method, address, ...rest);
  };
  for (const name of CLOSED) if (name in scope) scope[name] = closed;
  if (scope.Cache) scope.Cache.prototype.add = scope.Cache.prototype.addAll = closed;
  if (scope.navigator?.sendBeacon) scope.navigator.sendBeacon = () => false;
}
