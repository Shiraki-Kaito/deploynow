/** 定期取得を一件に制限し、編集中や新しい保存結果がある場合は古い応答を適用しない。 */
export function createStateRefresher({ canRefresh, getState, read, accept, onError }) {
  let pending = false;
  return async function refresh() {
    if (pending || !canRefresh()) return;
    pending = true;
    const before = getState();
    let applying = false;
    try {
      const result = await read();
      if (canRefresh() && getState() === before) {
        applying = true;
        await accept(result);
      }
    } catch (error) {
      if (applying || (canRefresh() && getState() === before)) onError(error);
    } finally {
      pending = false;
    }
  };
}
