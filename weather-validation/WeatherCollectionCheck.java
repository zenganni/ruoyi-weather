import java.lang.reflect.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.*;
import com.alibaba.fastjson2.*;
import com.ruoyi.system.mapper.WeatherMapper;
import com.ruoyi.system.service.WeatherService;
import com.ruoyi.system.api.RemoteWeatherCollectionService;
import com.ruoyi.common.core.domain.R;
import com.ruoyi.job.task.WeatherCollectTask;
import com.ruoyi.system.controller.WeatherCollectionController;
import com.ruoyi.common.security.annotation.InnerAuth;

public class WeatherCollectionCheck {
    static int checks=0, logs=0, saves=0, historicalSaves=0;
    static String payload, lastKind;
    static Map<String,String> histories=new HashMap<>();
    static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);checks++;}
    static String data(String date){return "{\"daily\":{\"time\":[\""+date+"\"],\"weather_code\":[1],\"temperature_2m_min\":[12],\"temperature_2m_max\":[22],\"precipitation_sum\":[0.3],\"wind_speed_10m_max\":[14]}}";}
    public static void main(String[] args) throws Exception {
        WeatherMapper mapper=(WeatherMapper)Proxy.newProxyInstance(WeatherMapper.class.getClassLoader(),new Class[]{WeatherMapper.class},(p,m,a)->{
            switch(m.getName()){
                case "history":return histories.get((String)a[1]);
                case "cached":return payload;
                case "saveHistory":histories.put((String)a[4],(String)a[10]);historicalSaves++;return null;
                case "saveCollection":saves++;lastKind=(String)a[5];return null;
                case "log":logs++;return 1;
                case "toString":return "test mapper";
                default:return null;
            }
        });
        WeatherService service=new WeatherService(mapper);
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Shanghai"));
        payload=data(today.toString());
        Map<String,String> result=service.collectDay(25,100,"Asia/Shanghai",today.toString());
        check(saves==1&&"forecast-snapshot".equals(lastKind),"today stored as forecast snapshot");
        check(logs==0,"scheduled collection does not forge user query logs");
        payload=data(today.plusDays(1).toString());service.collectDay(25,100,"Asia/Shanghai",today.plusDays(1).toString());
        check(saves==2&&"forecast-snapshot".equals(lastKind),"future snapshot stored");
        payload=data(today.minusDays(1).toString());service.collectDay(25,100,"Asia/Shanghai",today.minusDays(1).toString());
        check(saves==3&&"recent-model-history".equals(lastKind),"recent model history distinguished");
        String old=today.minusDays(7).toString();payload=data(old);
        result=service.collectDay(25,100,"Asia/Shanghai",old);
        check(historicalSaves==1&&"reanalysis".equals(result.get("sourceKind")),"old date saved as reanalysis");
        check("history-database-saved".equals(result.get("storage")),"archive receipt confirms write");
        result=service.collectDay(25,100,"Asia/Shanghai",old);
        check(historicalSaves==1&&"history-database".equals(result.get("storage")),"repeat reads persisted history");
        check(logs==0,"archive collection does not record a fake user");
        service.forecast(25,100,"Asia/Shanghai",old,9L);
        check(logs==1,"interactive query logging preserved");
        int before=saves;
        payload="{\"daily\":{\"time\":[\""+today+"\"],\"temperature_2m_max\":[null]}}";
        try{service.collectDay(25,100,"Asia/Shanghai",today.toString());throw new AssertionError();}
        catch(IllegalStateException expected){check(saves==before,"incomplete data not saved");}
        try{service.collectDay(Double.NaN,100,"Asia/Shanghai",today.toString());throw new AssertionError();}
        catch(IllegalArgumentException expected){check(true,"NaN rejected");}
        check(WeatherCollectionController.class.getMethod("collect",double.class,double.class,String.class,String.class)
            .isAnnotationPresent(InnerAuth.class),"collection endpoint restricted to internal calls");
        AtomicInteger calls=new AtomicInteger();
        RemoteWeatherCollectionService remote=(lat,lon,tz,date,source)->{
            calls.incrementAndGet();return R.ok(Map.of("storage","history-database","sourceKind","reanalysis"));};
        WeatherCollectTask task=new WeatherCollectTask(remote);
        task.daily("25","100","Asia/Shanghai",-7);
        check(calls.get()==1,"rolling day invokes collector");
        task.range("25","100","Asia/Shanghai",old,today.minusDays(6).toString());
        check(calls.get()==3,"range calls every selected day");
        int prior=calls.get();
        try{task.range("25","100","Asia/Shanghai",today.minusDays(40).toString(),today.toString());throw new AssertionError();}
        catch(IllegalArgumentException expected){check(calls.get()==prior,"oversized range makes no RPC");}
        try{task.range("25","100","Asia/Shanghai",today.toString(),old);throw new AssertionError();}
        catch(IllegalArgumentException expected){check(true,"reversed date range rejected");}
        try{task.daily("25","100","Asia/Shanghai",16);throw new AssertionError();}
        catch(IllegalArgumentException expected){check(true,"unsupported future offset rejected");}
        RemoteWeatherCollectionService failing=(lat,lon,tz,date,source)->R.fail("test failure");
        try{new WeatherCollectTask(failing).daily("25","100","Asia/Shanghai",-7);throw new AssertionError();}
        catch(IllegalStateException expected){check(true,"upstream failure causes failed Quartz execution");}
        Thread.currentThread().interrupt();
        try{task.daily("25","100","Asia/Shanghai",-7);throw new AssertionError();}
        catch(InterruptedException expected){check(true,"interruption stops collection");}
        finally{Thread.interrupted();}
        System.out.println("PASS: "+checks+" weather collection checks. No external HTTP or database was used.");
    }
}
