const REQUEST_TIMEOUT_MS = 15000;

/** 書き込みを自動再送せず、通信と応答の失敗を利用者向けのエラーにする。 */
export async function apiRequest(action, method = 'GET', data, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await (options.fetch ?? fetch)('/api/' + action, {
      method,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: controller.signal,
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('海からの応答を読めませんでした。保存状態を確認してください。');
    }
    if (!response.ok) {
      const error = new Error(result.error || '海につながりませんでした。');
      error.status = response.status;
      throw error;
    }
    return result;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error(
        '通信に時間がかかっています。保存状態を確認してから、もう一度お試しください。',
      );
    if (error instanceof TypeError)
      throw new Error('海につながりません。通信環境を確認してください。');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
