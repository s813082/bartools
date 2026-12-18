// 靜態網站前置 Worker：舊的 workers.dev 網址 301 到正式網域，其餘交給靜態資源。
const CANONICAL_HOST = "tools.barstudio.dev";
const OLD_HOST = "bartools.avthing.workers.dev";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === OLD_HOST) {
      return Response.redirect(`https://${CANONICAL_HOST}${url.pathname}${url.search}`, request.method === "GET" || request.method === "HEAD" ? 301 : 308);
    }
    return env.ASSETS.fetch(request);
  },
};
