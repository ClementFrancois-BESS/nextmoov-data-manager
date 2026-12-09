/** @type {import('next').NextConfig} */
const nextConfig = {
  // Les fichiers de l'interface sont lus au moment de la requête : on les embarque dans les fonctions.
  outputFileTracingIncludes: {
    '/': ['./ui/**/*'],
    '/rules.js': ['./lib/rules.js'],
  },
  poweredByHeader: false,
};
export default nextConfig;
