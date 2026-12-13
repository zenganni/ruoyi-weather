-- Run against the EXISTING RuoYi business database (ry-cloud), not Nacos configuration DB.
CREATE TABLE IF NOT EXISTS weather_cache (
 request_key CHAR(64) NOT NULL PRIMARY KEY,
 response_json LONGTEXT NOT NULL,
 fetched_at DATETIME NOT NULL,
 expires_at DATETIME NOT NULL,
 KEY idx_weather_cache_expiry(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS weather_favorite (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT NOT NULL,
 city_id VARCHAR(100) NOT NULL,
 city_json LONGTEXT NOT NULL,
 created_at DATETIME NOT NULL,
 UNIQUE KEY uk_weather_user_city(user_id,city_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS weather_query_log (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT NOT NULL,
 latitude DECIMAL(10,6) NOT NULL,
 longitude DECIMAL(10,6) NOT NULL,
 weather_date DATE NOT NULL,
 queried_at DATETIME NOT NULL,
 KEY idx_weather_query_user(user_id,queried_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Idempotent menu insert; execute once when no concurrent menu edits are in progress.
SET @weather_menu_id=(SELECT COALESCE(MAX(menu_id),0)+1 FROM sys_menu);
INSERT INTO sys_menu(menu_id,menu_name,parent_id,order_num,path,component,is_frame,is_cache,menu_type,visible,status,perms,icon,create_by,create_time,remark)
SELECT @weather_menu_id,'全球天气',0,6,'weather','weather/index',1,0,'C','0','0','weather:query','international','admin',NOW(),'全球天气、历史查询与城市收藏'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE component='weather/index');
-- Non-admin roles must be granted this menu through RuoYi role management.
-- Optional maintenance, schedule through RuoYi jobs as required:
-- DELETE FROM weather_cache WHERE expires_at < UTC_TIMESTAMP();
-- DELETE FROM weather_query_log WHERE queried_at < DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY);

-- V2: permanent archive reanalysis only. Forecasts/recent model history are NOT observations.
CREATE TABLE IF NOT EXISTS weather_history (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 location_key CHAR(64) NOT NULL,
 latitude DECIMAL(10,6) NOT NULL,
 longitude DECIMAL(10,6) NOT NULL,
 timezone VARCHAR(80) NOT NULL,
 weather_date DATE NOT NULL,
 source_kind VARCHAR(40) NOT NULL DEFAULT 'reanalysis',
 weather_code INT NULL,
 temp_min DECIMAL(8,2) NULL,
 temp_max DECIMAL(8,2) NULL,
 precipitation_sum DECIMAL(10,3) NULL,
 wind_max DECIMAL(10,3) NULL,
 response_json LONGTEXT NOT NULL,
 fetched_at DATETIME NOT NULL,
 UNIQUE KEY uk_weather_history_location_day(location_key,weather_date,source_kind),
 KEY idx_weather_history_date(weather_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
