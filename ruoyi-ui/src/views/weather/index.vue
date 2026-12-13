<template>
  <iframe ref="frame" class="weather-frame" :src="src" title="全球天气" allow="geolocation" @load="configure" />
</template>
<script>
import { getToken } from '@/utils/auth'
export default {
  name: 'Weather',
  data() { return { src: process.env.BASE_URL + 'weather/index.html?ruoyi=1' } },
  mounted() { window.addEventListener('message', this.onMessage) },
  beforeDestroy() { window.removeEventListener('message', this.onMessage) },
  methods: {
    configure() {
      if (this.$refs.frame) this.$refs.frame.contentWindow.postMessage({
        type: 'WEATHER_CONFIG', base: process.env.VUE_APP_BASE_API + '/system', token: getToken()
      }, window.location.origin)
    },
    onMessage(event) {
      if (event.origin === window.location.origin && event.source === this.$refs.frame?.contentWindow && event.data?.type === 'WEATHER_READY') this.configure()
    }
  }
}
</script>
<style scoped>
.weather-frame { width:100%;height:calc(100vh - 85px);border:0;display:block;background:#2c6693; }
</style>
