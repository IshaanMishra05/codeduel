import com.codeduel.codeduel.service.RankedCases;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

class GeneratedCaseDump {
  public static void main(String[] args) {
    for (String title : args) {
      for (int suite = 0; suite < 20; suite++) {
        for (var test : RankedCases.generate(title)) {
          var input = Base64.getEncoder().encodeToString(test.input().getBytes(StandardCharsets.UTF_8));
          System.out.println(title + "\t" + input + "\t" + test.expected());
        }
      }
    }
  }
}
