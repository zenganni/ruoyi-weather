package com.ruoyi.job.task;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import com.ruoyi.common.core.constant.SecurityConstants;
import com.ruoyi.common.core.domain.R;
import com.ruoyi.system.api.RemoteWeatherCollectionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** RuoYi Quartz target, editable in System Monitor / Scheduled Jobs. */
@Component("weatherCollectTask")
public class WeatherCollectTask {
    private static final Logger LOG=LoggerFactory.getLogger(WeatherCollectTask.class);
    private final RemoteWeatherCollectionService remote;
    public WeatherCollectTask(RemoteWeatherCollectionService remote){this.remote=remote;}

    public void range(String latitude,String longitude,String timezone,String startDate,String endDate)
        throws InterruptedException {
        double lat=Double.parseDouble(latitude),lon=Double.parseDouble(longitude);
        if(!Double.isFinite(lat)||!Double.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)
            throw new IllegalArgumentException("Invalid coordinates");
        ZoneId zone=ZoneId.of(timezone);
        LocalDate start=LocalDate.parse(startDate),end=LocalDate.parse(endDate);
        long days=ChronoUnit.DAYS.between(start,end)+1;
        if(days<1||days>31)throw new IllegalArgumentException("Date range must contain 1 to 31 days");
        if(start.isBefore(LocalDate.of(1940,1,1))||end.isAfter(LocalDate.now(zone).plusDays(15)))
            throw new IllegalArgumentException("Date outside supported weather range");
        for(LocalDate date=start;!date.isAfter(end);date=date.plusDays(1)) {
            if(Thread.currentThread().isInterrupted())throw new InterruptedException("Collection interrupted");
            R<Map<String,String>> result=remote.collect(lat,lon,timezone,date.toString(),SecurityConstants.INNER);
            if(result==null||result.getCode()!=R.SUCCESS||result.getData()==null)
                throw new IllegalStateException("Collection failed at "+date+"; completed earlier dates retained");
            String storage=result.getData().get("storage");
            if(!"history-database".equals(storage)&&!"history-database-saved".equals(storage)
                &&!"forecast-snapshot-saved".equals(storage))
                throw new IllegalStateException("No confirmed database write for "+date);
            LOG.info("Weather collection: lat={}, lon={}, date={}, source={}, storage={}",
                lat,lon,date,result.getData().get("sourceKind"),storage);
            if(date.isBefore(end)) {
                try{Thread.sleep(1000L);}
                catch(InterruptedException ex){Thread.currentThread().interrupt();throw ex;}
            }
        }
    }
    /** Offset 0 = today, 1 = tomorrow, -7 = seven days ago. */
    public void daily(String latitude,String longitude,String timezone,Integer offset) throws InterruptedException {
        if(offset==null||offset < -366||offset > 15)
            throw new IllegalArgumentException("Day offset must be -366 to 15");
        String date=LocalDate.now(ZoneId.of(timezone)).plusDays(offset).toString();
        range(latitude,longitude,timezone,date,date);
    }
}
