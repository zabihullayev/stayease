const API = {
  inflight: 0,

  beginLoad() {
    this.inflight += 1;
    let bar = document.querySelector('.loadbar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'loadbar';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', 'Loading');
      document.body.append(bar);
    }
    bar.hidden = false;
  },

  endLoad() {
    this.inflight = Math.max(0, this.inflight - 1);
    if (this.inflight === 0) {
      const bar = document.querySelector('.loadbar');
      if (bar) bar.hidden = true;
    }
  },

  token() {
    return localStorage.getItem('stayease_token');
  },

  setSession(token) {
    localStorage.setItem('stayease_token', token);
  },

  clearSession() {
    localStorage.removeItem('stayease_token');
  },

  async request(path, options = {}) {
    this.beginLoad();
    try {
      const headers = { ...(options.headers || {}) };
      if (options.body != null) {
        headers['Content-Type'] = options.contentType || 'application/json';
      }
      const token = this.token();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      let response;
      try {
        const { contentType, allow401, ...fetchOptions } = options;
        response = await fetch(path, { ...fetchOptions, headers });
      } catch (err) {
        const network = new Error('The server could not be reached.');
        network.status = 0;
        throw network;
      }

      const text = await response.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch (err) {
          data = null;
        }
      }

      if (response.status === 401 && !options.allow401) {
        this.clearSession();
      }
      if (!response.ok) {
        const error = new Error((data && data.error) || 'Request could not be processed.');
        error.status = response.status;
        throw error;
      }
      return data;
    } finally {
      this.endLoad();
    }
  },
};
