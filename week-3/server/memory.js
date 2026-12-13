export function createMemory(mode) {
  const shared = [];
  const conversations = new Map();
  return {
    read(id) {
      if (mode === "array") return shared.slice();
      if (mode === "map") return conversations.get(id) ?? [];
      return [];
    },
    save(id, pair) {
      if (mode === "array") shared.push(...pair);
      if (mode === "map") conversations.set(id, [...this.read(id), ...pair]);
    },
    clear(id) {
      if (mode === "array") shared.length = 0;
      if (mode === "map") conversations.delete(id);
    },
  };
}

export function queueConversations() {
  const pending = new Map();
  return async function inOrder(id, operation) {
    const tail = pending.get(id) ?? Promise.resolve();
    const work = tail.then(operation);
    const settled = work.then(() => undefined, () => undefined);
    pending.set(id, settled);
    try {
      return await work;
    } finally {
      if (pending.get(id) === settled) pending.delete(id);
    }
  };
}
