package com.ruoyi.system.api;

import java.util.Map;
import com.ruoyi.common.core.constant.SecurityConstants;
import com.ruoyi.common.core.constant.ServiceNameConstants;
import com.ruoyi.common.core.domain.R;
import com.ruoyi.system.api.factory.RemoteWeatherCollectionFallbackFactory;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

@FeignClient(contextId="remoteWeatherCollectionService", value=ServiceNameConstants.SYSTEM_SERVICE,
    fallbackFactory=RemoteWeatherCollectionFallbackFactory.class)
public interface RemoteWeatherCollectionService {
    @PostMapping("/weather/internal/collect")
    R<Map<String,String>> collect(@RequestParam("latitude") double latitude,
        @RequestParam("longitude") double longitude, @RequestParam("timezone") String timezone,
        @RequestParam("date") String date, @RequestHeader(SecurityConstants.FROM_SOURCE) String source);
}
