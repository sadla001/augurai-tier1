/** @type {import('next').NextConfig} */
module.exports = {
  // Embed a new offline shell version in the client bundle on each build.
  env: { NEXT_PUBLIC_PWA_VERSION: require("node:crypto").randomUUID() },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};
