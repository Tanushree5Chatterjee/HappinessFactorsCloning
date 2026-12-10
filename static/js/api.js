window.HappinessApi = {
  async request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    const response = await fetch(path, { ...options, headers });
    if (response.status === 204) return null;

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `The request failed with status ${response.status}.`);
    }
    return result;
  },
};
