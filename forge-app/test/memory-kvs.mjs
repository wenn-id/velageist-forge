// Mirror isolated reads, conditional creates and atomic transaction commits.
class MemoryKvs extends Map {
  getSecret() {
    return 'synthetic';
  }
  get(key) {
    return structuredClone(super.get(key));
  }
  set(key, value, options) {
    if (options?.keyPolicy === 'FAIL_IF_EXISTS' && this.has(key)) throw new Error('Occupied');
    return super.set(key, structuredClone(value));
  }
  transact() {
    const changes = new Map();
    const tx = {
      set(key, value) {
        changes.set(key, value);
        return tx;
      },
      delete(key) {
        changes.set(key, undefined);
        return tx;
      },
      execute: async () => {
        await new Promise((resolve) => setImmediate(resolve));
        if (this.failNext) {
          this.failNext = false;
          throw new Error('simulated timeout');
        }
        for (const [key, value] of changes) {
          if (value === undefined) this.delete(key);
          else this.set(key, value);
        }
      },
    };
    return tx;
  }
}

export const kvs = new MemoryKvs();
