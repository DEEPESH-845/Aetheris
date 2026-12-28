const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
/** Server-side only: the Vercel fallback is not exposed to the browser. */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");

export const GITHUB_URL = "https://github.com/DEEPESH-845/Aetheris";
export const CONTACT_URL = "https://www.linkedin.com/in/deepesh-kakkar/";
export const SENSOR_IMAGE = "ghcr.io/deepesh-845/aetheris-sensor:latest";
