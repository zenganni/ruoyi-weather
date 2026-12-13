import urllib.request,json,datetime,pathlib
base={'latitude':'24.4798','longitude':'118.0819','timezone':'Asia/Shanghai','daily':'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,wind_speed_10m_max','hourly':'temperature_2m,relative_humidity_2m,wind_speed_10m','wind_speed_unit':'kmh'}
from urllib.parse import urlencode

def get(url,p):
 with urllib.request.urlopen(url+'?'+urlencode(p),timeout=30) as r:return json.load(r)
now=get('https://api.open-meteo.com/v1/forecast',{**base,'forecast_days':16,'current':'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m'})
assert len(now['daily']['time'])==16
assert now['current']['temperature_2m'] is not None
pathlib.Path('/tmp/weather-fixture.json').write_text(json.dumps(now))
print('PASS Xiamen: real current, 16 daily records, hourly series')
old=get('https://archive-api.open-meteo.com/v1/archive',{**base,'start_date':'2025-06-01','end_date':'2025-06-01'})
assert old['daily']['time']==['2025-06-01'] and len(old['hourly']['time'])==24
print('PASS history: one requested date, 24 hourly records')
cities=get('https://geocoding-api.open-meteo.com/v1/search',{'name':'London','count':12,'language':'zh','format':'json'})
assert any(c['country_code']=='GB' for c in cities['results'])
print('PASS global city search: London + country disambiguation')
ny=get('https://api.open-meteo.com/v1/forecast',{'latitude':40.7143,'longitude':-74.006,'timezone':'America/New_York','daily':'weather_code,temperature_2m_max','forecast_days':7})
assert ny['timezone']=='America/New_York' and len(ny['daily']['time'])==7
print('PASS New York: timezone + 7 daily records')
