Krikbuzz Live – System Architecture

1. Project Overview

Krikbuzz Live is a real-time cricket match centre that provides live scores, ball-by-ball commentary, match predictions, leaderboards, fan chat, and AI-powered match insights.

2. Technology Stack

- Frontend: React.js, Vite, HTML, CSS, JavaScript
- Backend: Python, Flask
- Database: MySQL
- Real-time Communication: Flask-SocketIO
- Authentication: JWT
- Database Integration: SQLAlchemy
- HTTP Communication: Axios
- Real-time Client: Socket.IO Client

3. System Components

Frontend

The React frontend provides separate Fan and Admin dashboards. Users can view match scores, commentary, predictions, leaderboards, chat, and AI match insights.

Backend

The Flask backend handles authentication, match data, predictions, leaderboard calculations, chat messages, and AI-related requests through REST API endpoints.

Database

MySQL stores user accounts, match details, ball-by-ball records, predictions, chat messages, and leaderboard information.

Real-time Communication

Flask-SocketIO broadcasts live match events and chat messages to connected users. Missed ball updates can be retrieved using sequence numbers.

AI Features

AI features provide ball-by-ball commentary and match-related question answering based on available match data.

4. Application Workflow

1. Users register and log in.
2. The backend validates credentials and manages authentication.
3. The frontend retrieves match information through REST APIs.
4. Live match events are broadcast through WebSocket communication.
5. Users submit predictions and participate in fan chat.
6. The backend stores relevant information in MySQL.
7. AI features provide match commentary and data-based answers.

5. Main Features

- User authentication and role-based access.
- Live cricket scoreboard.
- Ball-by-ball commentary.
- Real-time match updates.
- Over predictions and leaderboard.
- Fan-to-fan live chat.
- AI-powered commentary and match Q&A.
- Separate Fan and Admin dashboards.

6. Conclusion

Krikbuzz Live combines web technologies, database management, real-time communication, and AI features to provide an interactive cricket experience.
