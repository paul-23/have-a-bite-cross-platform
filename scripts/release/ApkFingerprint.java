import com.android.apksig.ApkVerifier;
import java.io.File;
import java.security.MessageDigest;
import java.util.HexFormat;

// Use the SDK verifier directly. apksigner changed its human-readable signer
// labels in build-tools 37 and may print multiple schemes for one certificate.
class ApkFingerprint {
    public static void main(String[] args) throws Exception {
        var result = new ApkVerifier.Builder(new File(args[0])).build().verify();
        if (!result.isVerified()) {
            throw new SecurityException("Firma de APK no válida: " + result.getAllErrors());
        }
        var signers = result.getSignerCertificates();
        if (signers.size() != 1) {
            throw new SecurityException("Se esperaba un firmante. Encontrados: " + signers.size());
        }
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(signers.get(0).getEncoded());
        System.out.println(HexFormat.ofDelimiter(":").withUpperCase().formatHex(digest));
    }
}
