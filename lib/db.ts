import { neon } from "@neondatabase/serverless"
import postgres from "postgres"

const databaseUrl = process.env.DATABASE_URL!

// Check if DATABASE_URL is a Neon serverless URL (contains 'neon.tech' or starts with https://)
// Otherwise use postgres driver for standard PostgreSQL connection strings
const isNeonServerless = databaseUrl.includes("neon.tech") || databaseUrl.startsWith("https://")

// Use appropriate driver based on connection string
export const sql = isNeonServerless
  ? neon(databaseUrl) // Neon serverless driver for production
  : postgres(databaseUrl, { max: 1 }) // postgres driver for local PostgreSQL
