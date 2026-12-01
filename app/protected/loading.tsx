import Image from "next/image";
import { BRAND_ASSETS, BRAND_NAME } from "@/lib/brand";
import styles from "./loading.module.css";

export default function ProtectedLoading() {
  return (
    <div className={styles.overlay} role="status">
      <span className="sr-only">Loading {BRAND_NAME}</span>
      <div className={styles.frame}>
        <div className={styles.progress} aria-hidden="true" />
        <div className={styles.tile}>
          <Image
            src={`${BRAND_ASSETS}/splash-logo.webp`}
            alt=""
            width={360}
            height={224}
            className={styles.logo}
            loading="eager"
            fetchPriority="high"
            unoptimized
          />
        </div>
      </div>
    </div>
  );
}
