package com.ruoyi.system.service;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.ruoyi.system.mapper.WeatherMapper;
import org.springframework.stereotype.Service;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class WeatherService {
    private final WeatherMapper mapper;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    public WeatherService(WeatherMapper mapper){this.mapper=mapper;}

    public static void coordinates(double lat,double lon){
        if(!Double.isFinite(lat)||!Double.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)
            throw new IllegalArgumentException("经纬度超出范围");
    }
    public JSONObject cities(String name) throws Exception {
        name=name.trim();
        if(name.length()<2||name.length()>100)throw new IllegalArgumentException("城市名需要 2 至 100 个字符");
        return request("https://geocoding-api.open-meteo.com/v1/search",Map.of("name",name,"count","12","language","zh","format","json"));
    }
    public JSONObject forecast(double lat,double lon,String timezone,String date,Long userId) throws Exception {
        return forecastInternal(lat, lon, timezone, date, userId, true);
    }
    private JSONObject forecastInternal(double lat,double lon,String timezone,String date,Long userId,boolean recordQuery) throws Exception {
        coordinates(lat,lon);
        if(timezone==null||timezone.isBlank())timezone="UTC";
        ZoneId zone;
        try{zone="auto".equals(timezone)?ZoneId.of("UTC"):ZoneId.of(timezone);}catch(Exception e){throw new IllegalArgumentException("无效的城市时区");}
        LocalDate today=LocalDate.now(zone), selected=null;
        if(date!=null&&!date.isBlank()){
            try{selected=LocalDate.parse(date);}catch(Exception e){throw new IllegalArgumentException("日期格式应为 yyyy-MM-dd");}
            if(selected.isBefore(LocalDate.of(1940,1,1))||selected.isAfter(today.plusDays(15)))
                throw new IllegalArgumentException("可查询 1940 年至当地今天后 15 天以内的数据");
        }
        boolean archive=selected!=null&&selected.isBefore(today.minusDays(5));
        Map<String,String> q=new LinkedHashMap<>();
        q.put("latitude",Double.toString(lat));q.put("longitude",Double.toString(lon));q.put("timezone",timezone);
        q.put("daily","weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,wind_speed_10m_max");
        q.put("hourly","temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m,precipitation"+(archive?"":",precipitation_probability"));q.put("wind_speed_unit","kmh");
        if(selected!=null){q.put("start_date",selected.toString());q.put("end_date",selected.toString());}
        else {q.put("forecast_days","16");q.put("current","temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m");}
        String url=archive?"https://archive-api.open-meteo.com/v1/archive":"https://api.open-meteo.com/v1/forecast";
        String key=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((url+q).getBytes(StandardCharsets.UTF_8)));
        String locationKey=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((Double.toString(lat)+":"+Double.toString(lon)+":"+timezone).getBytes(StandardCharsets.UTF_8)));
        String persistent=archive?mapper.history(locationKey,selected.toString(),"reanalysis"):null;
        if(persistent!=null){
            JSONObject stored=JSON.parseObject(persistent);
            stored.put("_storage","history-database");
            if(recordQuery) mapper.log(userId,lat,lon,selected.toString());
            return stored;
        }
        String cached=mapper.cached(key);
        JSONObject result;
        if(cached!=null)result=JSON.parseObject(cached);
        else {
            result=request(url,q);
            result.put("_meta",Map.of("provider","Open-Meteo","fetchedAt",Instant.now().toString(),"kind",archive?"reanalysis":selected!=null&&selected.isBefore(today)?"recent-model-history":"forecast"));
            mapper.cache(key,result.toJSONString(),archive?86400:900);
        }
        if(archive){
            JSONObject daily=result.getJSONObject("daily");
            if(daily!=null&&daily.getJSONArray("time")!=null&&!daily.getJSONArray("time").isEmpty()
              && selected.toString().equals(daily.getJSONArray("time").getString(0))
              && daily.getJSONArray("temperature_2m_max").get(0)!=null){
                mapper.saveHistory(locationKey,lat,lon,timezone,selected.toString(),
                  daily.getJSONArray("weather_code").getInteger(0),
                  daily.getJSONArray("temperature_2m_min").getDouble(0),daily.getJSONArray("temperature_2m_max").getDouble(0),
                  daily.getJSONArray("precipitation_sum").getDouble(0),daily.getJSONArray("wind_speed_10m_max").getDouble(0),result.toJSONString());
                result.put("_storage","history-database-saved");
            }
        }
        if(recordQuery) mapper.log(userId,lat,lon,selected==null?today.toString():selected.toString());
        return result;
    }
    /** Scheduled collection does not impersonate a user or write user query logs. */
    public Map<String,String> collectDay(double lat,double lon,String timezone,String date) throws Exception {
        coordinates(lat,lon);
        String tz=(timezone==null||timezone.isBlank()||"auto".equals(timezone))?"UTC":timezone;
        ZoneId zone=ZoneId.of(tz);
        LocalDate selected=LocalDate.parse(date), today=LocalDate.now(zone);
        JSONObject result=forecastInternal(lat,lon,tz,date,null,false);
        JSONObject daily=result.getJSONObject("daily");
        if(daily==null || daily.getJSONArray("time")==null || daily.getJSONArray("time").isEmpty()
            || !date.equals(daily.getJSONArray("time").getString(0))
            || daily.getJSONArray("temperature_2m_max")==null
            || daily.getJSONArray("temperature_2m_max").isEmpty()
            || daily.getJSONArray("temperature_2m_max").get(0)==null) {
            throw new IllegalStateException("Weather response is incomplete; no collection record saved");
        }
        String kind=selected.isBefore(today.minusDays(5))?"reanalysis":
            selected.isBefore(today)?"recent-model-history":"forecast-snapshot";
        if(!"reanalysis".equals(kind)) {
            String key=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest((Double.toString(lat)+":"+Double.toString(lon)+":"+tz).getBytes(StandardCharsets.UTF_8)));
            mapper.saveCollection(key,lat,lon,tz,date,kind,
                daily.getJSONArray("weather_code").getInteger(0),
                daily.getJSONArray("temperature_2m_min").getDouble(0),
                daily.getJSONArray("temperature_2m_max").getDouble(0),
                daily.getJSONArray("precipitation_sum").getDouble(0),
                daily.getJSONArray("wind_speed_10m_max").getDouble(0),result.toJSONString());
        }
        return Map.of("date",date,"sourceKind",kind,"storage",
            "reanalysis".equals(kind)?result.getString("_storage"):"forecast-snapshot-saved");
    }
    private JSONObject request(String base,Map<String,String> params) throws Exception {
        StringBuilder query=new StringBuilder(base).append('?');
        for(var p:params.entrySet())query.append(URLEncoder.encode(p.getKey(),StandardCharsets.UTF_8)).append('=').append(URLEncoder.encode(p.getValue(),StandardCharsets.UTF_8)).append('&');
        HttpRequest req=HttpRequest.newBuilder(URI.create(query.toString())).timeout(Duration.ofSeconds(18)).header("Accept","application/json").GET().build();
        HttpResponse<String> response=client.send(req,HttpResponse.BodyHandlers.ofString());
        if(response.statusCode()!=200)throw new IllegalStateException("天气数据源暂不可用，请稍后重试");
        JSONObject result=JSON.parseObject(response.body());
        if(result==null||result.getBooleanValue("error"))throw new IllegalStateException("该城市或日期的数据暂不可用");
        return result;
    }
}
