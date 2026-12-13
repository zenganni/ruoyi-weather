import com.ruoyi.system.mapper.WeatherMapper;
import com.ruoyi.system.service.WeatherService;
import java.util.*;
import java.time.*;
public class WeatherHistoryContractTest {
 static class MemoryMapper implements WeatherMapper {
  String history;int cacheReads=0,saves=0,logs=0;
  public String cached(String k){cacheReads++;return "{\"daily\":{\"time\":[\"2025-06-01\"],\"weather_code\":[61],\"temperature_2m_min\":[18],\"temperature_2m_max\":[21],\"precipitation_sum\":[7.2],\"wind_speed_10m_max\":[10.1]}}";}
  public void cache(String k,String j,int t){}
  public List<Map<String,Object>> favorites(Long u){return List.of();}
  public void favorite(Long u,String c,String j){}
  public int remove(Long u,String c){return 0;}
  public void log(Long u,double a,double b,String d){logs++;}
  public String history(String k,String d,String kind){return history;}
  public void saveHistory(String k,double lat,double lon,String tz,String d,Integer code,Double min,Double max,Double rain,Double wind,String json){
    if(!d.equals("2025-06-01")||rain!=7.2)throw new AssertionError("incorrect archive values");history=json;saves++;
  }
 }
 public static void main(String[] args)throws Exception {
  MemoryMapper mapper=new MemoryMapper();WeatherService service=new WeatherService(mapper);
  var first=service.forecast(34.26,108.94,"Asia/Shanghai","2025-06-01",42L);
  if(!"history-database-saved".equals(first.getString("_storage"))||mapper.saves!=1)throw new AssertionError("archive not saved");
  var second=service.forecast(34.26,108.94,"Asia/Shanghai","2025-06-01",42L);
  if(!"history-database".equals(second.getString("_storage"))||mapper.cacheReads!=1||mapper.logs!=2)throw new AssertionError("persistent read path not used");
  System.out.println("PASS archive saved once; repeat query reads persistent history before cache/provider; query logs preserved");
  try{service.forecast(100,0,"UTC",null,42L);throw new AssertionError();}catch(IllegalArgumentException expected){}
  try{service.forecast(0,0,"UTC",LocalDate.now(ZoneId.of("UTC")).plusDays(16).toString(),42L);throw new AssertionError();}catch(IllegalArgumentException expected){}
  System.out.println("PASS invalid coordinates and unsupported future date rejected");
 }
}
