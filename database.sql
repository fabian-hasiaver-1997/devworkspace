-- DevWorkspace Database Schema (MySQL)
-- Optimized for production and container configurations

CREATE DATABASE IF NOT EXISTS devworkspace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE devworkspace;

-- 1. Users Table (Project Leaders and Developers)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(100) PRIMARY KEY, -- Supports custom IDs (e.g., 'mem-1783...') or auto-generated UUIDs
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NULL, -- Optional, used for auth/login
    role ENUM('developer', 'project_leader') DEFAULT 'developer',
    avatar_url VARCHAR(500) NULL,
    is_approved BOOLEAN DEFAULT FALSE,
    specialty VARCHAR(100) DEFAULT 'Fullstack',
    status VARCHAR(50) DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Index for roles to accelerate leadership or contributor queries
CREATE INDEX idx_users_role ON users(role);

-- 2. Integrations Table (Trello, Slack, GitHub, GitLab accounts per user)
CREATE TABLE IF NOT EXISTS integrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(100) NOT NULL,
    platform ENUM('trello', 'slack', 'github', 'gitlab') NOT NULL,
    username VARCHAR(255) NOT NULL, -- Account username registered (e.g. githubUsername, gitlabUsername)
    token_or_key TEXT NULL, -- Optional access token or key
    channel_or_meta VARCHAR(255) NULL, -- For Slack channels or extra meta info
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_platform (user_id, platform),
    CONSTRAINT fk_integrations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Tasks Table (Imported and synchronized from Trello)
CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(100) PRIMARY KEY, -- Trello card ID
    title VARCHAR(500) NOT NULL,
    description TEXT NULL,
    list_id VARCHAR(100) NOT NULL,
    list_name VARCHAR(100) NOT NULL,
    assignee_id VARCHAR(100) NULL,
    branch_name VARCHAR(255) NULL,
    github_pr_number INT NULL,
    github_pr_url VARCHAR(500) NULL,
    worker_completed BOOLEAN DEFAULT FALSE,
    trello_url VARCHAR(500) NULL,
    updated_at VARCHAR(100) NULL,
    CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Performance index for list boards and kanban queries
CREATE INDEX idx_tasks_list ON tasks(list_id);
CREATE INDEX idx_tasks_assignee ON tasks(assignee_id);

-- 4. Automatically Created Branches Table
CREATE TABLE IF NOT EXISTS branches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    branch_name VARCHAR(255) NOT NULL UNIQUE,
    user_id VARCHAR(100) NOT NULL, -- Developer or Project Leader who triggered the creation
    task_id VARCHAR(100) NULL, -- Reference to the Trello card / Task
    repo_name VARCHAR(255) NOT NULL, -- Target repository (GitHub/GitLab)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_branches_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_branches_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
);

CREATE INDEX idx_branches_user_task ON branches(user_id, task_id);

-- 5. Global App Configurations Table
CREATE TABLE IF NOT EXISTS app_config (
    id INT AUTO_INCREMENT PRIMARY KEY,
    github_token VARCHAR(500) NULL,
    github_owner VARCHAR(255) NULL,
    github_repo VARCHAR(255) NULL,
    git_provider ENUM('github', 'gitlab') DEFAULT 'github',
    gitlab_token VARCHAR(500) NULL,
    gitlab_owner VARCHAR(255) NULL,
    gitlab_repo VARCHAR(255) NULL,
    trello_key VARCHAR(255) NULL,
    trello_token VARCHAR(500) NULL,
    trello_board_id VARCHAR(100) NULL,
    trello_to_do_list_id VARCHAR(100) NULL,
    trello_in_progress_list_id VARCHAR(100) NULL,
    trello_done_list_id VARCHAR(100) NULL,
    leader_password VARCHAR(255) NULL,
    leader_name VARCHAR(255) NULL,
    leader_github_username VARCHAR(255) NULL,
    leader_avatar_url VARCHAR(500) NULL,
    leader_email VARCHAR(255) NULL,
    password_last_changed VARCHAR(100) NULL,
    leader_slack_username VARCHAR(255) NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 6. System Log Table
CREATE TABLE IF NOT EXISTS system_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id VARCHAR(100) NULL,
    action VARCHAR(255) NOT NULL,
    details TEXT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_logs_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
);

-- 7. Chat Messages Table
CREATE TABLE IF NOT EXISTS messages (
    id VARCHAR(100) PRIMARY KEY,
    sender_id VARCHAR(100) NULL,
    sender_name VARCHAR(255) NOT NULL,
    sender_avatar_url VARCHAR(500) NULL,
    text TEXT NOT NULL,
    channel VARCHAR(100) DEFAULT '#general',
    is_system BOOLEAN DEFAULT FALSE,
    created_at VARCHAR(100) NOT NULL
);

-- Index for real-time channels and order sorting in messages
CREATE INDEX idx_messages_channel_created ON messages(channel, created_at);
