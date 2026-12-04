/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep native DB drivers, email client, and cloud uploader out of the server bundle.
  serverExternalPackages: ["pg", "@prisma/client", "@prisma/adapter-pg", "nodemailer", "cloudinary"],
};

export default nextConfig;
