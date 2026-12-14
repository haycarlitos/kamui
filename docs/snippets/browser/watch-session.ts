import { renewedConnection, watchSession, type Connection, type SessionEnd } from '@starknetfoundation/kamui-sdk';
import type { ProviderInterface } from 'starknet';

// For apps sharing a connection through localStorage. onEnded disables session actions
// in this tab and can offer reconnect. It must leave the shared store alone.
export function watchSharedSession(
  initial: Connection,
  provider: ProviderInterface,
  onConnection: (connection: Connection) => void,
  onEnded: (end: SessionEnd) => void,
): () => void {
  let connection = initial;
  const watch = (current: Connection) =>
    watchSession(current, provider, (end) => {
      if (!renewedConnection(current, localStorage)) onEnded(end);
    });
  let stop = watch(connection);

  function adoptRenewal() {
    const renewed = renewedConnection(connection, localStorage);
    if (!renewed) return;
    stop();
    connection = renewed;
    onConnection(renewed);
    stop = watch(renewed);
  }

  function onStorage(event: StorageEvent) {
    if (event.storageArea === localStorage) adoptRenewal();
  }

  window.addEventListener('storage', onStorage);
  adoptRenewal();
  return () => {
    window.removeEventListener('storage', onStorage);
    stop();
  };
}
