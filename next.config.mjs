/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep native DB drivers and email client out of the server bundle.
  serverExternalPackages: ["better-sqlite3", "@prisma/client", "@prisma/adapter-better-sqlite3", "nodemailer"],
};

export default nextConfig;
