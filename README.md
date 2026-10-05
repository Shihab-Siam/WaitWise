# WaitWise

> Don't just show me my queue number. Tell me when I'll actually be served — and how much I can trust that prediction.

A two-sided mobile platform for clinic queue management and waiting-time prediction.

## What it does

Patients book appointments, track the live queue, see how long they will actually wait, and get AI-powered advice on when to leave home. Clinic staff manage the queue in real time from the same app.

Every prediction is honest: it reports both the estimated wait **and** a confidence score, so users know how much to trust it.

## Tech stack

- **Mobile:** React Native + Expo SDK 57 + TypeScript
- **Navigation:** React Navigation v7
- **Styling:** React Native StyleSheet
- **Animations:** Moti + Reanimated 4
- **Backend:** Node.js 22 + Express 5 + TypeScript
- **Database:** PostgreSQL (Neon) via Prisma Next 8
- **Real-time:** Socket.IO
- **Auth:** JWT + bcrypt + Email/Phone OTP
- **AI:** Google Gemini 3.8 Flash + rule-based fallback
- **Maps:** react-native-maps + OpenRouteService + OpenStreetMap
- **Uploads:** Cloudinary
- **Deployment:** Render (backend) + EAS Build (mobile APK)
- **Monitoring:** UptimeRobot

## Project structure

    waitwise/
    ├── mobile/          React Native app (patient + staff)
    ├── server/          Node + Express backend
    │   ├── src/
    │   │   ├── routes/         API endpoints
    │   │   ├── controllers/    Request handlers
    │   │   ├── services/       Business logic
    │   │   ├── middleware/     Auth, errors
    │   │   ├── socket/         Socket.IO
    │   │   ├── prisma/         Prisma Next contract + client
    │   │   └── scripts/        Seed + demo data
    │   └── prisma/             Migrations
    ├── docs/            ERD, notes, progress
    └── ml/              ML experiments

## Features

### Patient side
- Register with email + username + password + phone
- Email OTP verification
- Search clinics by name or area
- Search doctors by name or specialization
- Book appointments with cascading dropdowns + date + time
- Live queue position (token tracking)
- Predicted wait time with confidence score
- Delayed-doctor detection
- In-app map with real driving and walking times
- AI assistant: "Should I go now?"
- Community feed with posts, comments, likes, ratings (all real-time)
- Cancel appointment
- Announcements from the clinic

### Staff side
- Role-based login
- Live queue dashboard
- Complete / skip / call specific patient
- Pause doctor / report delay
- Add walk-in patient
- Broadcast announcements to patients

## API endpoints (sample)

    POST   /api/auth/register
    POST   /api/auth/login
    GET    /api/auth/me
    POST   /api/auth/otp/request
    POST   /api/auth/otp/confirm
    GET    /api/auth/check-username?u=USERNAME

    GET    /api/clinics
    GET    /api/clinics/:id
    GET    /api/clinics/:id/doctors
    GET    /api/clinics/:id/media
    GET    /api/clinics/map

    POST   /api/appointments
    GET    /api/appointments/my?page=1&limit=5
    POST   /api/appointments/:id/cancel

    GET    /api/predictions?doctorId=&date=
    GET    /api/predictions/appointment/:id

    GET    /api/queue/status
    POST   /api/queue/check-in

    GET    /api/staff/queue-v2?doctorId=
    POST   /api/staff/walk-in
    POST   /api/staff/pause
    POST   /api/staff/report-delay

    POST   /api/ai/ask
    POST   /api/announcements

    WebSocket: queue:update, post:update, feed:new-post, announcement:new

## Local development

    # Backend
    cd server
    npm install
    npm run dev

    # Mobile
    cd mobile
    npm install
    npx expo start

## Live demo

- Backend: https://waitwise-ayid.onrender.com
- Mobile: EAS Build APK

## Author

Shihab Siam — [GitHub](https://github.com/Shihab-Siam)
