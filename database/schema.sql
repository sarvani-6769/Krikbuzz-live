-- ==========================================================
-- Krikbuzz Live — MySQL 8.0 Schema (MySQL Workbench compatible)
-- Run this script in MySQL Workbench or mysql CLI:
--   SOURCE d:/KrikkBuzz Live/database/schema.sql;
-- ==========================================================

CREATE DATABASE IF NOT EXISTS krikbuzz_live
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE krikbuzz_live;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'fan',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Matches
CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(64) PRIMARY KEY,
  team_one VARCHAR(120) NOT NULL,
  team_two VARCHAR(120) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'live',
  current_innings INT NOT NULL DEFAULT 1,
  cycle_number INT NOT NULL DEFAULT 1,
  max_overs INT NOT NULL DEFAULT 20,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_matches_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Balls (ball-by-ball deliveries with monotonically increasing seq per match)
CREATE TABLE IF NOT EXISTS balls (
  id INT AUTO_INCREMENT PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL,
  cycle_number INT NOT NULL DEFAULT 1,
  innings INT NOT NULL DEFAULT 1,
  seq INT NOT NULL,
  over_number INT NOT NULL,
  ball_number INT NOT NULL,
  is_legal TINYINT(1) NOT NULL DEFAULT 1,
  batter VARCHAR(120) NOT NULL,
  bowler VARCHAR(120) NOT NULL,
  runs INT NOT NULL DEFAULT 0,
  extra_runs INT NOT NULL DEFAULT 0,
  wickets INT NOT NULL DEFAULT 0,
  ball_type VARCHAR(32) NOT NULL,
  commentary TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_balls_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  UNIQUE KEY uq_balls_match_seq (match_id, seq),
  INDEX idx_balls_match_innings_over (match_id, cycle_number, innings, over_number),
  INDEX idx_balls_match_seq (match_id, seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Predictions
CREATE TABLE IF NOT EXISTS predictions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  match_id VARCHAR(64) NOT NULL,
  cycle_number INT NOT NULL DEFAULT 1,
  innings INT NOT NULL,
  over_number INT NOT NULL,
  bucket VARCHAR(16) NOT NULL,
  points INT NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_predictions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_predictions_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  UNIQUE KEY uq_predictions_user_over (user_id, match_id, cycle_number, innings, over_number),
  INDEX idx_predictions_lookup (match_id, cycle_number, innings, over_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Chat messages
CREATE TABLE IF NOT EXISTS chat_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  match_id VARCHAR(64) NOT NULL,
  message TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chat_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  INDEX idx_chat_match_created (match_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Leaderboard
CREATE TABLE IF NOT EXISTS leaderboard (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  match_id VARCHAR(64) NOT NULL,
  total_points INT NOT NULL DEFAULT 0,
  correct_predictions INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_leaderboard_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_leaderboard_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  UNIQUE KEY uq_leaderboard_user_match (user_id, match_id),
  INDEX idx_leaderboard_ranking (match_id, total_points, correct_predictions)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
