package com.ruoyi.system.controller;
import java.util.Map;
import com.ruoyi.common.core.domain.R;
import com.ruoyi.common.security.annotation.InnerAuth;
import com.ruoyi.system.service.WeatherService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/weather/internal")
public class WeatherCollectionController {
    private static final Logger LOG=LoggerFactory.getLogger(WeatherCollectionController.class);
    private final WeatherService service;
    public WeatherCollectionController(WeatherService service){this.service=service;}
    @InnerAuth
    @PostMapping("/collect")
    public R<Map<String,String>> collect(@RequestParam("latitude") double lat,
        @RequestParam("longitude") double lon,@RequestParam("timezone") String timezone,
        @RequestParam("date") String date) {
        try{return R.ok(service.collectDay(lat,lon,timezone,date));}
        catch(Exception ex){
            LOG.warn("Scheduled weather collection failed: lat={}, lon={}, date={}",lat,lon,date,ex);
            return R.fail("Weather collection failed; check city/date, upstream network and system logs");
        }
    }
}
