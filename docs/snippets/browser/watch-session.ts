import { renewedConnection, watchSession, type Connection, type SessionEnd } from '@starknetfoundation/kamui-sdk';
import type { ProviderInterface } from 'starknet';

export type SharedSessionWatch = {
  /** Switch to a renewal the store holds, if there is one. True when it did. */
  adoptRenewal: () => boolean;
  stop: () => void;
};

// For apps sharing a connection through localStorage. onEnded disables session actions
// in this tab and can offer reconnect. It must leave the shared store alone.
// A tab gets no storage event for its own writes: after extendWithPopup resolves in this
// tab, call adoptRenewal() yourself.
export function watchSharedSession(
  initial: Connection,
  provider: ProviderInterface,
  onConnection: (connection: Connection) => void,
  onEnded: (end: SessionEnd) => void,
): SharedSessionWatch {
  let connection = initial;
  let stop = () => {};

  // watchSession can end synchronously (an expired session), before it returns its stop.
  function watch(current: Connection) {
    const stopCurrent = watchSession(current, provider, (end) => {
      // A renewal already in the store is not an end: carry on with it instead.
      if (current === connection && !adoptRenewal()) onEnded(end);
    });
    if (current === connection) stop = stopCurrent;
  }

  function adoptRenewal(): boolean {
    const renewed = renewedConnection(connection, localStorage);
    if (!renewed) return false;
    stop();
    connection = renewed;
    onConnection(renewed);
    watch(renewed);
    return true;
  }

  watch(connection);

  function onStorage(event: StorageEvent) {
    if (event.storageArea === localStorage) adoptRenewal();
  }

  window.addEventListener('storage', onStorage);
  adoptRenewal();
  return {
    adoptRenewal,
    stop: () => {
      window.removeEventListener('storage', onStorage);
      stop();
    },
  };
}
