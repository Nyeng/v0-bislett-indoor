# Bislett Indoor Track Workout Analyzer

A Next.js application for analyzing indoor track workouts at Bislett Stadium (546.5m per round). The app integrates with Strava to automatically analyze interval workouts, detect warmups/pauses/cooldowns, and calculate accurate pace metrics based on the track's specific distance.

[![Deployed on Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?style=for-the-badge&logo=vercel)](https://vercel.com/vegards-projects-08af2dfb/v0-bislett-pace-calculator)
[![Built with v0](https://img.shields.io/badge/Built%20with-v0.app-black?style=for-the-badge)](https://v0.app/chat/ovCooGZtK38)

## Overview

This application helps runners analyze their indoor track workouts at Bislett Stadium by:

- **Automatically detecting workout structure**: Identifies warmup, work intervals, pauses, and cooldown from Strava lap data
- **Smart round estimation**: Calculates how many rounds (546.5m each) were run in each interval, even when GPS data is inaccurate
- **Pace calculation**: Converts lap times to accurate pace per km based on the track's specific distance
- **Workout comparison**: Save and categorize workouts for tracking progress over time
- **Mock data support**: Test with real workout data without Strava API access

## Key Features

### 1. Automatic Workout Analysis

The app automatically analyzes Strava lap data to identify:

- **Warmup**: First lap longer than 6 minutes
- **Work Intervals**: Fast-paced laps (typically 4-6 minutes)
- **Pauses**: Short, slow recovery periods between intervals (typically 1-2 minutes)
- **Cooldown**: Final slow lap

**Example**: A 5×6 minute interval workout structure:
\`\`\`
10:59 warmup
06:00 interval
01:30 pause
06:00 interval
01:30 pause
06:00 interval
01:30 pause
06:00 interval
01:30 pause
06:00 interval
01:30 pause
02:32 cooldown
\`\`\`

See `__tests__/5x6-workout.e2e.test.ts` for a complete example.

### 2. Smart Round Estimation

The analyzer uses time-based estimation with GPS validation to determine how many rounds (546.5m) were run in each interval:

- Calculates baseline round time from work intervals
- Estimates rounds using time ratios
- Validates against GPS distance when available
- Handles "forgotten laps" where multiple rounds are recorded as one lap
- Provides confidence levels (high/medium/low) for estimates

### 3. Pace & Speed Calculation

- Converts lap times to pace per km based on Bislett track distance (546.5m)
- Calculates speed in km/h
- Accounts for estimated rounds when GPS distance is inaccurate

### 4. Workout Management

- Save workouts with categories and labels
- Compare workouts over time
- Filter by category or labels
- View detailed lap-by-lap analysis with heart rate data

### 5. Mock Data System

Test the application with real workout data without Strava API:

- **Mock API endpoints**: `/api/mock/activities`, `/api/mock/activities/[id]/laps`, `/api/mock/activities/[id]/streams`
- **Mock page**: Navigate to `/mock` to view test workouts
- **Test data structure**: Store workouts in `__tests__/testdata/` folders
- **Easy porting**: Export workouts from Strava and add to test data

**Local Strava mock (own profile data + local PostgreSQL):**

- Set `NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true` in `.env.local` to use file-based Strava data instead of the live API.
- When enabled, activities/laps/streams are loaded from `__tests__/testdata/` (e.g. `bislett-5k/` with your own `laps.json`, `streams.json`).
- The UI shows a **"Local mock (file data)"** badge when this is active. Code that uses mock is clearly marked with `USE_LOCAL_STRAVA_MOCK` and "MOCK" comments in API routes.

**Bypass login for local development:**

- Set `LOCAL_DEV_ATHLETE_ID=<your_strava_athlete_id>` in `.env.local` (e.g. `9888040` from your profile data). No Strava OAuth is required; the app treats you as logged in with that athlete ID for saved-activities and session.
- The UI shows a **"Local dev (no login)"** badge when this is active. Use together with `NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true` for full local testing: file-based activities + save to local PostgreSQL without connecting Strava.

## Architecture

### Core Components

- **`lib/bislett-laps-analyzer.ts`**: Main analysis engine
  - Detects warmup/pause/cooldown
  - Estimates rounds per interval
  - Calculates pace and speed

- **`components/workouts-dashboard.tsx`**: Main workout management interface
  - Lists Strava activities
  - Displays analyzed laps
  - Saves workouts to database

- **`components/bislett-calculator.tsx`**: Manual pace calculator
  - Calculate pace for manual entries
  - Import from Strava workouts

- **`app/api/mock/*`**: Mock API endpoints for testing
  - Serves test data from `__tests__/testdata/`
  - Mirrors real Strava API structure

### Database Schema

- **`strava_tokens`**: Stores Strava OAuth tokens
- **`saved_activities`**: Stores saved workouts with categories, labels, and lap data

### Test Structure

#### E2E Tests

E2E tests demonstrate real workout structures and validate the analyzer's behavior:

- **`__tests__/5x6-workout.e2e.test.ts`**: Validates a 5×6 minute interval workout structure
  - Verifies warmup detection (10:59)
  - Confirms 5 work intervals (6:00 each)
  - Validates 5 pauses (1:30 each)
  - Checks cooldown (2:32)

#### Unit Tests

- **`__tests__/bislett-laps-analyzer.test.ts`**: Tests lap analysis logic
- **`__tests__/strava-utils.test.ts`**: Tests utility functions
- **`__tests__/saved-activities-service.test.ts`**: Tests database operations

#### Test Helpers

- **`__tests__/test-helpers.ts`**: Utilities for loading test data from JSON files
  - `loadLapsFromTestData()`: Loads laps from JSON
  - `loadStreamsFromTestData()`: Loads heart rate streams
  - `convertRawLapToStravaLap()`: Converts API format to app format

## Setup

### Prerequisites

- Node.js 20+
- PostgreSQL (local or remote)
- Strava API credentials (optional, for production use)

### Installation

1. **Clone and install dependencies**:
   \`\`\`bash
   npm install
   \`\`\`

2. **Set up PostgreSQL**:
   \`\`\`bash
   # Start PostgreSQL (macOS with Homebrew)
   brew services start postgresql@14
   
   # Create database
   createdb bislett_indoor
   \`\`\`

3. **Configure environment**:
   Create `.env.local`:
   \`\`\`env
   DATABASE_URL="postgresql://username@localhost:5432/bislett_indoor?sslmode=disable"
   STRAVA_CLIENT_ID=your_client_id
   STRAVA_CLIENT_SECRET=your_client_secret
   \`\`\`

4. **Run database migrations**:
   \`\`\`bash
   psql -d bislett_indoor -f scripts/001-create-strava-tokens.sql
   psql -d bislett_indoor -f scripts/002-fix-strava-tokens-column.sql
   psql -d bislett_indoor -f scripts/003-create-saved-activities.sql
   psql -d bislett_indoor -f scripts/004-add-description-fields.sql
   \`\`\`

5. **Start development server**:
   \`\`\`bash
   npm run dev
   \`\`\`

6. **Run tests**:
   \`\`\`bash
   npm test
   \`\`\`

## Using Mock Data

### View Mock Workouts

Navigate to `http://localhost:3000/mock` to see all test workouts from `__tests__/testdata/activities.json`.

### Add New Test Workouts

1. **Export from Strava**:
   - Get activity ID from Strava
   - Export laps: `GET /api/v3/activities/{id}/laps`
   - Export streams: `GET /api/v3/activities/{id}/streams?keys=heartrate,time`

2. **Create test data folder**:
   \`\`\`bash
   mkdir __tests__/testdata/your-workout-name
   \`\`\`

3. **Add JSON files**:
   - `laps.json`: Array of lap objects from Strava API
   - `streams.json`: Object with `heartrate` and `time` arrays

4. **Add to activities.json**:
   - Add the activity object to `__tests__/testdata/activities.json`

5. **Map activity to folder**:
   - Update `lib/mock-data-helper.ts`:
   \`\`\`typescript
   const explicitMappings: Record<number, string> = {
     17004727464: "6x6",
     YOUR_ACTIVITY_ID: "your-workout-name",
   }
   \`\`\`

6. **Create E2E test** (optional):
   - Add test in `__tests__/` to validate workout structure
   - See `__tests__/5x6-workout.e2e.test.ts` as example

## API Endpoints

### Strava Integration

- `GET /api/strava/activities` - List user's activities
- `GET /api/strava/activities/[id]/laps` - Get laps for activity
- `GET /api/strava/activities/[id]/streams` - Get heart rate streams
- `GET /api/strava/callback` - OAuth callback
- `GET /api/strava/session` - Get current session

### Mock Data

- `GET /api/mock/activities` - List mock activities
- `GET /api/mock/activities/[id]/laps` - Get mock laps
- `GET /api/mock/activities/[id]/streams` - Get mock streams

### Saved Workouts

- `GET /api/saved-activities` - List saved workouts
- `POST /api/saved-activities` - Save a workout
- `DELETE /api/saved-activities/[id]` - Delete a workout

## Pages

- `/` - Main workouts dashboard
- `/bislett` - Manual pace calculator
- `/mock` - View mock/test workouts

## Development

### Running Tests

\`\`\`bash
# Run all tests
npm test

# Run specific test file
npx vitest run __tests__/5x6-workout.e2e.test.ts

# Watch mode
npm test -- --watch
\`\`\`

### Code Structure

\`\`\`
├── app/                    # Next.js app router
│   ├── api/               # API routes
│   │   ├── mock/          # Mock data endpoints
│   │   └── strava/        # Strava integration
│   ├── bislett/           # Pace calculator page
│   └── mock/              # Mock workouts viewer
├── components/             # React components
│   ├── bislett-calculator.tsx
│   ├── workouts-dashboard.tsx
│   └── ui/                # shadcn/ui components
├── lib/                    # Core logic
│   ├── bislett-laps-analyzer.ts  # Main analyzer
│   ├── strava-utils.ts           # Utilities
│   └── mock-data-helper.ts       # Mock data helpers
├── __tests__/              # Tests
│   ├── testdata/           # Test workout data
│   │   ├── 6x6/           # 5×6 workout example
│   │   └── activities.json
│   ├── 5x6-workout.e2e.test.ts
│   └── test-helpers.ts
└── scripts/                # SQL migration scripts
\`\`\`

## Example: Understanding a Workout

The E2E test in `__tests__/5x6-workout.e2e.test.ts` demonstrates how the analyzer processes a real workout:

\`\`\`typescript
// Load real workout data from Strava
const laps = loadLapsFromTestData("6x6/laps.json")
const analyzed = analyzeLaps(laps)

// The analyzer automatically identifies:
// - Warmup: 10:59 (first long lap)
// - 5 work intervals: 6:00 each
// - 5 pauses: 1:30 each (between intervals)
// - Cooldown: 2:32 (final slow lap)
\`\`\`

This test validates that the analyzer correctly:
1. Detects the warmup phase
2. Identifies work intervals vs pauses
3. Estimates rounds for each interval
4. Calculates accurate pace metrics

## Contributing

When adding new features:

1. **Add E2E tests** for new workout types in `__tests__/`
2. **Update test data** in `__tests__/testdata/` if needed
3. **Document workout structure** in test comments
4. **Update this README** with new features

## License

Private project - not for public use.
