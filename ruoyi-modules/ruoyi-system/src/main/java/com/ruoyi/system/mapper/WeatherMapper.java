package com.ruoyi.system.mapper;

import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.*;

/** Weather storage; user ownership always comes from the authenticated session. */
@Mapper
public interface WeatherMapper {
    @Select("SELECT response_json FROM weather_cache WHERE request_key=#{key} AND expires_at > UTC_TIMESTAMP()")
    String cached(@Param("key") String key);

    @Insert("INSERT INTO weather_cache(request_key,response_json,fetched_at,expires_at) VALUES(#{key},#{json},UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL #{ttl} SECOND)) ON DUPLICATE KEY UPDATE response_json=VALUES(response_json),fetched_at=VALUES(fetched_at),expires_at=VALUES(expires_at)")
    void cache(@Param("key") String key, @Param("json") String json, @Param("ttl") int ttl);

    @Select("SELECT city_json AS cityJson FROM weather_favorite WHERE user_id=#{userId} ORDER BY created_at DESC")
    List<Map<String,Object>> favorites(@Param("userId") Long userId);

    @Insert("INSERT INTO weather_favorite(user_id,city_id,city_json,created_at) VALUES(#{userId},#{cityId},#{json},UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE city_json=VALUES(city_json)")
    void favorite(@Param("userId") Long userId, @Param("cityId") String cityId, @Param("json") String json);

    @Delete("DELETE FROM weather_favorite WHERE user_id=#{userId} AND city_id=#{cityId}")
    int remove(@Param("userId") Long userId, @Param("cityId") String cityId);

    @Insert("INSERT INTO weather_query_log(user_id,latitude,longitude,weather_date,queried_at) VALUES(#{userId},#{lat},#{lon},#{date},UTC_TIMESTAMP())")
    void log(@Param("userId") Long userId,@Param("lat") double lat,@Param("lon") double lon,@Param("date") String date);

    @Select("SELECT response_json FROM weather_history WHERE location_key=#{key} AND weather_date=#{date} AND source_kind=#{kind}")
    String history(@Param("key") String key,@Param("date") String date,@Param("kind") String kind);

    @Insert("INSERT INTO weather_history(location_key,latitude,longitude,timezone,weather_date,source_kind,weather_code,temp_min,temp_max,precipitation_sum,wind_max,response_json,fetched_at) VALUES(#{key},#{lat},#{lon},#{tz},#{date},'reanalysis',#{code},#{min},#{max},#{rain},#{wind},#{json},UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE response_json=VALUES(response_json),weather_code=VALUES(weather_code),temp_min=VALUES(temp_min),temp_max=VALUES(temp_max),precipitation_sum=VALUES(precipitation_sum),wind_max=VALUES(wind_max),fetched_at=VALUES(fetched_at)")
    void saveHistory(@Param("key") String key,@Param("lat") double lat,@Param("lon") double lon,@Param("tz") String tz,@Param("date") String date,@Param("code") Integer code,@Param("min") Double min,@Param("max") Double max,@Param("rain") Double rain,@Param("wind") Double wind,@Param("json") String json);

    /** Same location/day/source is updated instead of inserting duplicates. */
    @Insert("INSERT INTO weather_history(location_key,latitude,longitude,timezone,weather_date,source_kind,weather_code,temp_min,temp_max,precipitation_sum,wind_max,response_json,fetched_at) VALUES(#{key},#{lat},#{lon},#{tz},#{date},#{kind},#{code},#{min},#{max},#{rain},#{wind},#{json},UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE response_json=VALUES(response_json),weather_code=VALUES(weather_code),temp_min=VALUES(temp_min),temp_max=VALUES(temp_max),precipitation_sum=VALUES(precipitation_sum),wind_max=VALUES(wind_max),fetched_at=VALUES(fetched_at)")
    void saveCollection(@Param("key") String key,@Param("lat") double lat,@Param("lon") double lon,@Param("tz") String tz,@Param("date") String date,@Param("kind") String kind,@Param("code") Integer code,@Param("min") Double min,@Param("max") Double max,@Param("rain") Double rain,@Param("wind") Double wind,@Param("json") String json);
}
