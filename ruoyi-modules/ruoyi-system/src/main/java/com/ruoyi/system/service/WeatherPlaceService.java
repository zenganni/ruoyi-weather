package com.ruoyi.system.service;

import com.alibaba.fastjson2.*;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Value;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.*;

/** Names never replace the caller's GPS coordinates. Nearby-city fallback is explicitly labelled. */
@Service
public class WeatherPlaceService {
    private final List<JSONObject> places = new ArrayList<>();
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final Map<String, CachedPlace> reverseCache = new LinkedHashMap<>();
    private long nextPhotonRequest;
    @Value("${weather.location.photon-base-url:https://photon.komoot.io}")
    private String photonBase;
    private record CachedPlace(long at, JSONObject place) {}
    private static final Map<String,String> CAPITALS = Map.ofEntries(
        Map.entry("云南","昆明"),Map.entry("福建","福州"),Map.entry("广东","广州"),Map.entry("浙江","杭州"),Map.entry("四川","成都"),
        Map.entry("湖南","长沙"),Map.entry("湖北","武汉"),Map.entry("江苏","南京"),Map.entry("安徽","合肥"),Map.entry("江西","南昌"),
        Map.entry("山东","济南"),Map.entry("山西","太原"),Map.entry("陕西","西安"),Map.entry("河南","郑州"),Map.entry("河北","石家庄"),
        Map.entry("辽宁","沈阳"),Map.entry("吉林","长春"),Map.entry("黑龙江","哈尔滨"),Map.entry("海南","海口"),Map.entry("贵州","贵阳"),
        Map.entry("甘肃","兰州"),Map.entry("青海","西宁"),Map.entry("广西","南宁"),Map.entry("宁夏","银川"),Map.entry("新疆","乌鲁木齐"),
        Map.entry("西藏","拉萨"),Map.entry("内蒙古","呼和浩特"));
    public WeatherPlaceService() {
        try (var in = getClass().getResourceAsStream("/weather/places-index.json")) {
            if (in == null) throw new IllegalStateException("缺少 weather/places-index.json");
            JSONArray rows = JSON.parseObject(new String(in.readAllBytes(), StandardCharsets.UTF_8)).getJSONArray("rows");
            for (Object raw : rows) {
                JSONArray r = (JSONArray) raw;
                JSONObject c = new JSONObject();
                c.put("id", r.getLong(0)); c.put("name", r.getString(1)); c.put("aliases", r.getJSONArray(2));
                c.put("latitude", r.getDouble(3)); c.put("longitude", r.getDouble(4));
                String code = r.getString(5);
                c.put("country_code", code); c.put("country", new Locale("", code).getDisplayCountry(Locale.SIMPLIFIED_CHINESE));
                c.put("admin1", r.getString(6)); c.put("timezone", r.getString(7));
                c.put("population", r.getLong(8)); c.put("feature_code", r.getString(9)); c.put("source", "GeoNames");
                places.add(c);
            }
        } catch (Exception e) { throw new IllegalStateException("城市索引加载失败", e); }
    }
    private static String norm(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT)
            .replaceAll("[\\s·,，'’_-]", "").replaceFirst("市$", "");
    }
    private static double score(JSONObject c, String q) {
        String[] parts=q.split("[,，]");
        String context=norm(String.join(" ",Objects.toString(c.get("country"),""),Objects.toString(c.get("admin1"),""),Objects.toString(c.get("admin2"),""),Objects.toString(c.get("admin3"),""),new Locale("",Objects.toString(c.get("country_code"),"")).getDisplayCountry(Locale.ENGLISH)));
        for(int i=1;i<parts.length;i++)if(!context.contains(norm(parts[i])))return -1;
        q=norm(parts[0]); boolean districtQuery=q.matches(".*[区县]$");
        if(districtQuery)q=q.replaceFirst("[区县]$","");
        String n = norm(c.getString("name")); if(districtQuery)n=n.replaceFirst("[区县]$",""); boolean exact = n.equals(q), prefix = n.startsWith(q);
        JSONArray aliases = c.getJSONArray("aliases");
        if (aliases != null) for (Object a: aliases) { String s = norm(String.valueOf(a)); if(districtQuery)s=s.replaceFirst("[区县]$",""); exact |= s.equals(q); prefix |= s.startsWith(q); }
        if (!exact && !prefix) return -1;
        String f = c.getString("feature_code"); if (f == null) f = "";
        double s = exact ? 10000 : 5000;
        boolean district = f.equals("PPLX") || ("CN".equals(c.getString("country_code")) && Objects.toString(c.get("name"),"").matches(".*[区县]$"));
        s += district ? 1400 : (f.matches("PPL[AC].*") || (f.startsWith("PPL") && c.getLongValue("population")>=15000 && !Objects.toString(c.get("name"),"").matches(".*[乡镇村]$"))) ? 2500 : f.equals("ADM1") ? 1000 : f.startsWith("ADM") ? 1400 : 0;
        if(districtQuery)s += district ? 6000 : -3000;
        s += Math.log10(1 + Math.max(0,c.getLongValue("population"))) * 80;
        if ("CN".equals(c.getString("country_code")) && q.matches(".*[\\x{3400}-\\x{9fff}].*")) s += 300;
        return s;
    }
    public JSONObject search(String query) throws Exception {
        if (query == null || query.trim().length() < 2 || query.length() > 100) throw new IllegalArgumentException("地名需要 2 至 100 个字符");
        String q = query.trim(), region = norm(q).replaceFirst("省$", "");
        String capital = CAPITALS.get(region);
        List<JSONObject> found = new ArrayList<>();
        if (capital != null) {
            for (JSONObject p: places) if ("CN".equals(p.getString("country_code")) && norm(capital).equals(norm(p.getString("name")))) {
                JSONObject c = new JSONObject(p); c.put("searchHint",region+"省会城市"); found.add(c);
            }
        } else {
            for (JSONObject p: places) if (score(p,q) >= 0) found.add(p);
            // Exact major cities are available offline. Less-known towns/districts still use the live index.
            if (found.stream().noneMatch(c -> score(c,q) > 12000)) {
                try {
                    JSONObject remote = get("https://geocoding-api.open-meteo.com/v1/search", Map.of("name",query.trim(),"count","100","language","zh","format","json"));
                    JSONArray rs = remote.getJSONArray("results");
                    if (rs != null) for (Object o: rs) found.add((JSONObject)o);
                } catch (Exception e) { if (found.isEmpty()) throw new IllegalStateException("城市搜索网络暂不可用，请重试或选择常用城市",e); }
            }
            Map<String,JSONObject> unique = new LinkedHashMap<>();
            for (JSONObject c: found) if (score(c,q) >= 0 && c.get("latitude") != null && c.get("longitude") != null) unique.putIfAbsent(c.getString("id"),c);
            found = new ArrayList<>(unique.values());
            found.sort(Comparator.comparingDouble((JSONObject c)->score(c,q)).reversed());
        }
        JSONObject result = new JSONObject(); result.put("results",found.stream().limit(20).toList()); return result;
    }
    private static double distance(double lat, double lon, double a, double b) {
        double dlat=Math.toRadians(lat-a),dlon=Math.toRadians(lon-b);
        double h=Math.pow(Math.sin(dlat/2),2)+Math.cos(Math.toRadians(lat))*Math.cos(Math.toRadians(a))*Math.pow(Math.sin(dlon/2),2);
        return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
    }
    public JSONObject reverse(double lat, double lon) throws Exception {
        WeatherService.coordinates(lat,lon);
        String key=String.format(Locale.ROOT,"%.3f:%.3f",lat,lon);
        synchronized(reverseCache) {
            CachedPlace cached=reverseCache.get(key);
            if(cached!=null && System.currentTimeMillis()-cached.at()<86400000) return new JSONObject(cached.place());
        }
        JSONObject result=null;
        boolean permit;
        synchronized(this) { long now=System.currentTimeMillis(); permit=now>=nextPhotonRequest; if(permit)nextPhotonRequest=now+1100; }
        if(permit && photonBase!=null && !photonBase.isBlank()) try {
            JSONObject j=get(photonBase.replaceAll("/+$","")+"/reverse",Map.of("lat",Double.toString(lat),"lon",Double.toString(lon),"limit","1"));
            JSONArray features=j.getJSONArray("features");
            if(features!=null && !features.isEmpty()) {
                JSONObject feature=features.getJSONObject(0),p=feature.getJSONObject("properties");
                JSONArray point=feature.getJSONObject("geometry").getJSONArray("coordinates");
                String name=p.getString("city");
                if((name==null||name.isBlank()) && "city".equals(p.getString("osm_value"))) name=p.getString("name");
                if(name!=null && !name.isBlank() && distance(lat,lon,point.getDoubleValue(1),point.getDoubleValue(0))<5) {
                    result=new JSONObject();result.put("name",name); result.put("country",p.getString("country"));result.put("country_code",p.getString("countrycode"));
                    result.put("admin1",p.getString("state"));result.put("district",p.getString("district"));
                    result.put("source","Photon / OpenStreetMap");result.put("approximate",false);
                }
            }
        } catch(Exception ignored) { /* offline city lookup below */ }
        if(result==null) {
            JSONObject closest=null;double km=Double.POSITIVE_INFINITY;
            for(JSONObject p:places) { double d=distance(lat,lon,p.getDoubleValue("latitude"),p.getDoubleValue("longitude"));if(d<km){closest=p;km=d;} }
            if(closest!=null && km<=40) {
                result=new JSONObject(closest);result.put("district","");result.put("sublocality","");result.put("approximate",true);
                result.put("distanceKm",km);result.put("source","GeoNames-nearby");
            }
        }
        if(result==null)throw new IllegalStateException("该坐标暂无可确认的城市名称，天气仍按定位坐标查询");
        // A reverse response is only a name label; always retain caller coordinates.
        result.put("latitude",lat);result.put("longitude",lon);
        if(!Boolean.TRUE.equals(result.getBoolean("approximate"))) synchronized(reverseCache) {
            if(reverseCache.size()>=256)reverseCache.remove(reverseCache.keySet().iterator().next());
            reverseCache.put(key,new CachedPlace(System.currentTimeMillis(),new JSONObject(result)));
        }
        return result;
    }
    private JSONObject get(String base,Map<String,String> params) throws Exception {
        StringJoiner q=new StringJoiner("&");for(var e:params.entrySet())q.add(URLEncoder.encode(e.getKey(),StandardCharsets.UTF_8)+"="+URLEncoder.encode(e.getValue(),StandardCharsets.UTF_8));
        HttpRequest req=HttpRequest.newBuilder(URI.create(base+"?"+q)).timeout(Duration.ofSeconds(5)).header("User-Agent","WeatherAtlas-RuoYi/8.0 (weather application)").header("Accept","application/json").GET().build();
        HttpResponse<String> r=client.send(req,HttpResponse.BodyHandlers.ofString());if(r.statusCode()!=200)throw new IllegalStateException("地名服务暂不可用");return JSON.parseObject(r.body());
    }
}
