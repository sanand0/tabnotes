// @ts-check

/** @param {(content:any)=>Promise<void>} write @param {{onError?:(error:any)=>any}} options */
export function createSerializedWriter(write, { onError = () => {} } = {}) {
  let running = false;
  let pending = null;
  let lastSuccessful;

  const run = async (item) => {
    running = true;
    try {
      if (item.content !== lastSuccessful) {
        await write(item.content);
        lastSuccessful = item.content;
      }
      item.waiters.forEach(({ resolve }) => resolve());
    } catch (error) {
      onError(error);
      item.waiters.forEach(({ reject }) => reject(error));
    } finally {
      if (pending) {
        const next = pending;
        pending = null;
        void run(next);
      } else running = false;
    }
  };

  return {
    schedule(content) {
      if (!running && content === lastSuccessful) return Promise.resolve();
      const promise = new Promise((resolve, reject) => {
        if (!running) void run({ content, waiters: [{ resolve, reject }] });
        else if (pending) {
          pending.content = content;
          pending.waiters.push({ resolve, reject });
        } else pending = { content, waiters: [{ resolve, reject }] };
      });
      return promise;
    },
  };
}
