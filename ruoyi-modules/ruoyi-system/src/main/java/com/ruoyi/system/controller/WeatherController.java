package com.ruoyi.system.controller;

import com.alibaba.fastjson2.JSONObject;
import com.ruoyi.common.core.web.domain.AjaxResult;
import com.ruoyi.common.security.annotation.RequiresPermissions;
import com.ruoyi.common.security.utils.SecurityUtils;
import com.ruoyi.system.mapper.WeatherMapper;
import com.ruoyi.system.service.WeatherService;
import com.ruoyi.system.service.WeatherPlaceService;
import org.springframework.web.bind.annotation.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@RestController
@RequestMapping("/weather")
public class WeatherController {
    private static final Logger LOG=LoggerFactory.getLogger(WeatherController.class);
    private final WeatherService service;
    private final WeatherMapper mapper;
    private final WeatherPlaceService places;
    public WeatherController(WeatherService service,WeatherMapper mapper,WeatherPlaceService places){this.service=service;this.mapper=mapper;this.places=places;}

    @GetMapping("/cities")
    @RequiresPermissions("weather:query")
    public AjaxResult cities(@RequestParam("name") String name){
        try{return AjaxResult.success(places.search(name));}
        catch(IllegalArgumentException e){return AjaxResult.error(e.getMessage());}
        catch(Exception e){LOG.warn("Weather city lookup failed",e);return AjaxResult.error("城市搜索暂不可用，请稍后重试");}
    }
    @GetMapping("/reverse")
    @RequiresPermissions("weather:query")
    public AjaxResult reverse(@RequestParam("latitude") double lat,@RequestParam("longitude") double lon){
        try{return AjaxResult.success(places.reverse(lat,lon));}
        catch(IllegalArgumentException e){return AjaxResult.error(e.getMessage());}
        catch(Exception e){LOG.debug("Weather location name lookup failed",e);return AjaxResult.error("城市名称暂不可用，天气仍按定位坐标查询");}
    }
    @GetMapping("/forecast")
    @RequiresPermissions("weather:query")
    public AjaxResult forecast(@RequestParam("latitude") double lat,@RequestParam("longitude") double lon,
       @RequestParam(value="timezone",defaultValue="UTC") String timezone,@RequestParam(value="date",required=false) String date){
        try{return AjaxResult.success(service.forecast(lat,lon,timezone,date,SecurityUtils.getUserId()));}
        catch(IllegalArgumentException e){return AjaxResult.error(e.getMessage());}
        catch(Exception e){LOG.warn("Weather forecast lookup failed",e);return AjaxResult.error("天气查询失败，请检查数据源网络及天气数据表，稍后重试");}
    }
    @GetMapping("/favorites")
    @RequiresPermissions("weather:query")
    public AjaxResult favorites(){return AjaxResult.success(mapper.favorites(SecurityUtils.getUserId()));}

    @PostMapping("/favorites")
    @RequiresPermissions("weather:query")
    public AjaxResult favorite(@RequestBody JSONObject city){
        try {
            String id=city.getString("id"),name=city.getString("name");
            if(id==null||id.isBlank()||id.length()>100||name==null||name.isBlank()||name.length()>100||city.toJSONString().length()>5000)
                return AjaxResult.error("城市信息格式无效");
            if(city.get("latitude")==null||city.get("longitude")==null)return AjaxResult.error("城市坐标不能为空");
            WeatherService.coordinates(city.getDoubleValue("latitude"),city.getDoubleValue("longitude"));
            mapper.favorite(SecurityUtils.getUserId(),id,city.toJSONString());return AjaxResult.success();
        } catch(IllegalArgumentException e){return AjaxResult.error("城市信息格式无效");}
    }
    @DeleteMapping("/favorites")
    @RequiresPermissions("weather:query")
    public AjaxResult remove(@RequestParam("cityId") String id){mapper.remove(SecurityUtils.getUserId(),id);return AjaxResult.success();}
}
