package com.ruoyi.system.api.factory;
import com.ruoyi.common.core.domain.R;
import com.ruoyi.system.api.RemoteWeatherCollectionService;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;
@Component
public class RemoteWeatherCollectionFallbackFactory implements FallbackFactory<RemoteWeatherCollectionService> {
    @Override public RemoteWeatherCollectionService create(Throwable cause) {
        return (lat,lon,tz,date,source)->R.fail("Weather collection service unavailable; inspect system/job logs");
    }
}
