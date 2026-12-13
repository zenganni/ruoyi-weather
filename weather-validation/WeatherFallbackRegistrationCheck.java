import org.springframework.boot.context.annotation.ImportCandidates;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import com.ruoyi.system.api.factory.RemoteWeatherCollectionFallbackFactory;
import com.ruoyi.common.core.domain.R;
public class WeatherFallbackRegistrationCheck {
    public static void main(String[] args) {
        String factory=RemoteWeatherCollectionFallbackFactory.class.getName();
        if(!ImportCandidates.load(AutoConfiguration.class,Thread.currentThread().getContextClassLoader())
                .getCandidates().contains(factory))throw new AssertionError("Fallback not discoverable in Boot metadata");
        try(AnnotationConfigApplicationContext context=new AnnotationConfigApplicationContext()) {
            context.register(RemoteWeatherCollectionFallbackFactory.class);
            context.refresh();
            var bean=context.getBean(RemoteWeatherCollectionFallbackFactory.class);
            if(bean.create(new RuntimeException("test")).collect(25,100,"Asia/Shanghai","2026-11-01","inner").getCode()==R.SUCCESS)
                throw new AssertionError("Fallback must report failure");
        }
        System.out.println("PASS: Boot discovers the fallback registration; real Spring context resolves its bean and fallback reports failure.");
    }
}
