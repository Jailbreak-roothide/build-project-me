# Build Trạm — nhật ký sửa lỗi

## v35
- **Tính năng mới:** tab thứ 7 "Nguồn jinsb" (file mới `jinsb-source-tab.js`), đóng gói tweak jinsb (package.json
  + tweak.js) thành một "source" (repo.json + packages/<id>-<version>.json, có sha256) rồi đăng lên GitHub Pages —
  giống hệt cấu trúc các source jinsb có sẵn ngoài cộng đồng, dán thẳng link vào tab Sources của app jinsb.
  - Nhập tên → tạo repo công khai + bật Pages (dùng chung luồng của tab Tạo web).
  - Thêm tweak bằng 1 file .zip (quét mọi thư mục có cả package.json lẫn tweak.js, không giới hạn số tweak trong
    1 zip, không phụ thuộc zip có thư mục gốc lồng hay không), hoặc dán tay package.json + tweak.js cho 1 tweak.
  - Danh sách tweak trong nguồn, nút Sửa (nạp lại 2 ô dán) / Xoá từng tweak; sửa tên/mô tả nguồn; kiểm tra link.
  - Tự kiểm tra `package.json`: `id` phải đúng định dạng bundle-id-like (chữ/số/chấm/gạch ngang), có `version`;
    cảnh báo nếu `app` còn là placeholder kiểu `<...>` — lỗi này từng làm `tools/make_source.py` của jinsb fail.
- **File đổi:** `jinsb-source-tab.js` (mới), `assets/index-fix34.js` (thêm tab `jsrc` vào mảng tab và khối render),
  `index.html` (thêm thẻ script).
- **Chưa kiểm tra:** chưa chạy với GitHub thật — mới kiểm tra cú pháp (`node --check`) và đọc lại luồng API so với
  `repo-tab.js`/`site-tab.js` (dùng chung `window.__zapi`, `window.__zrepo.commit`, `window.__zsite.unzip/clean`).

## v34 (18/12/2026)
- **Thêm (tab Tạo web):** đổi tên repo đang chọn ở tab Source/Build thì app tự cập nhật tên mới và tải lại; Đổi tên web (đổi luôn link); Xoá web (xoá repo, cần token có quyền xoá repo); Xoá hết file; danh sách web đã tạo có nút Mở / Xoá web; mục "Lịch sử đăng" (20 lần gần nhất) có nút Khôi phục về bản cũ.
- **Sửa (tab Tạo web):** tải .zip hoặc nhiều file = thay toàn bộ web (file cũ bị xoá); ô code tự nạp lại index.html mới sau khi tải. 1 file .html chỉ thay index.html.
- **Tính năng mới:** tab thứ 6 "Tạo web" (file mới `site-tab.js`), đăng web HTML tĩnh kiểu Netlify Drop:
  - Nhập tên web → app tạo repo công khai + bật GitHub Pages, ra link `https://tên.github.io/tên-web/`.
  - Dán code HTML vào ô rồi "Đăng lên web" (thành `index.html`), có nút "Xem thử".
  - Hoặc chọn 1 file .html, nhiều file (html/css/js/ảnh), hoặc 1 file .zip cả web (tự bỏ thư mục gốc, lọc `__MACOSX`, `.DS_Store`).
  - Xem danh sách file trên web, nút Sửa (nạp file chữ vào ô code) và Xoá; tự kiểm tra link sau khi đăng; nhớ các web đã tạo.
- **File đổi:** `site-tab.js` (mới), `assets/index-fix34.js` (thay `index-fix32.js`; tab bar chia 2 hàng × 3 nút), `index.html`.
- **Chưa kiểm tra:** đã chạy thử bằng GitHub giả trong trình duyệt cỡ iPhone (tạo web, đăng HTML, đăng .zip); chưa thử với GitHub thật. Mỗi file tối đa 95 MB. Token cần quyền repo (Contents + Pages ghi).

## v32 (17/12/2026)
- **Góp ý:** xoá chữ gợi ý `build_ios=false...` ở tab Build bằng link; thêm tab tạo repo cho máy jailbreak (Sileo).
- **Sửa:** tab "Build bằng link" bỏ hẳn ô gõ tay input (đã có ô tích chọn).
- **Tính năng mới:** tab thứ 5 "Repo Sileo" (file mới `repo-tab.js`):
  - Tạo repo công khai trên GitHub + tự bật GitHub Pages, ra link repo (vd `https://tên.github.io/tên-repo/`), nút Sao chép / Thêm vào Sileo / Mở trang.
  - Chọn file .deb (được chọn nhiều file) là tự tải lên: app đọc thông tin gói trong .deb (gz / xz / lzma; nén kiểu khác thì lấy từ tên file), tính MD5/SHA1/SHA256, tạo `Packages`, `Packages.gz`, `Release` và đẩy lên repo trong 1 commit. Cùng gói + kiến trúc thì thay bản cũ.
  - Mỗi gói đặt được tên hiển thị và Mục (Section); có nút Lưu và Xoá.
  - Tải giao diện web repo bằng file .html (thành `index.html`), hoặc quay về giao diện mặc định do app tạo.
  - Tự kiểm tra link: trang web, `Release`, `Packages` (đúng số gói), `Packages.gz`, tải được từng .deb; sau khi tải lên tự chờ GitHub Pages cập nhật (tối đa ~4 phút) rồi báo hợp lệ hay chưa. Có nút "Kiểm tra link".
  - Thông tin repo lưu trong `buildtram-repo.json` của repo nên mở lại ở máy khác vẫn thấy đủ.
- **File đổi:** `repo-tab.js` (mới), `sync-fix.js`, `assets/index-fix32.js` (thay `index-fix31.js`), `index.html`.
- **Chưa kiểm tra:** đã chạy thử toàn bộ luồng bằng GitHub giả trong trình duyệt giả lập cỡ iPhone và thử đọc .deb tự tạo (gz/xz/lzma); chưa thử với GitHub, Sileo và .deb thật. File .deb lớn (hàng chục MB) có thể chậm; GitHub giới hạn 100 MB mỗi file. Token cần quyền repo (fine-grained: Contents + Pages ghi).

## v31 (16/12/2026)
- **Lỗi:** dán link xong chỉ hiện "Đang đọc workflow…", không hiện ô tích chọn.
- **Nguyên nhân:** dán link làm app đọc workflow 2 lần liền (sự kiện paste/blur); lần đọc thứ 2 thoát sớm nhưng đã đánh dấu lần 1 là cũ nên kết quả lần 1 bị bỏ.
- **Sửa:** chỉ đánh dấu lần đọc mới khi thật sự đọc lại; đọc các file workflow song song cho nhanh.
- **File đổi:** `sync-fix.js`, `assets/index-fix31.js` (thay `index-fix30.js`), `index.html`.
- **Chưa kiểm tra:** thử lại giao diện giả lập với cả 2 sự kiện change + blur thì hiện đúng; chưa thử với PiliPlus thật.

## v30 (16/12/2026)
- **Góp ý:** bật/tắt nền tảng cần build khó, gõ tay `build_ios=false...`.
- **Sửa:** tab "Build bằng link": dán link xong app tự đọc workflow của repo và hiện ô tích chọn cho từng input (vd build_android, build_ios...), có nút "Bật hết / Tắt hết"; input dạng chữ có ô nhập, dạng choice có danh sách chọn. Giá trị mặc định lấy từ yml. Ô gõ tay chỉ hiện khi repo không có input.
- **Thêm:** nhận diện workflow build cả khi chỉ có `flutter build`, `apk`, `ipa`.
- **File đổi:** `sync-fix.js`, `assets/index-fix30.js` (thay `index-fix29.js`), `index.html`.
- **Chưa kiểm tra:** đã thử giao diện bằng trình duyệt giả lập với GitHub giả (hiện đúng ô tích), chưa thử với PiliPlus thật trên iPhone.

## v29 (16/12/2026)
- **Lỗi:** repo PiliPlus: Build bằng link chạy xong nhưng mọi job (linux_x64, mac, ios, Release Android, win_x64) đều "Bỏ qua".
- **Nguyên nhân:** workflow chính có input kiểu `build_android` (mặc định true) và job chỉ chạy khi input đó bật. App thay `on:` bằng `workflow_dispatch:` trống nên input mất, điều kiện `if:` sai, job bị bỏ qua.
- **Sửa:** giữ nguyên khối `workflow_dispatch` (kèm inputs và giá trị mặc định) của repo, vẫn bỏ push/pull_request/schedule để khỏi tự chạy. Thêm ô "Input workflow (tuỳ chọn)" ở tab Build bằng link, ví dụ `build_ios=false, build_mac=false` để chỉ build nền tảng cần.
- **File đổi:** `sync-fix.js`, `assets/index-fix29.js` (thay `index-fix28.js`), `index.html`.
- **Chưa kiểm tra:** chưa chạy với PiliPlus thật (đã đọc điều kiện job của build.yml). Không điền input thì chạy mặc định = build cả 5 nền tảng. Input không tồn tại thì GitHub từ chối, app tự dùng mẫu của app.

## v28 (16/12/2026)
- **Lỗi:** Build bằng link: workflow của repo không chạy được — `failed to fetch workflow: ./.github/workflows/win_x64.yml was not found` (app rơi về mẫu của app).
- **Nguyên nhân:** workflow chính của repo gọi workflow con (`uses: ./.github/workflows/xxx.yml`), nhưng app chỉ chép workflow chính sang repo trung gian.
- **Sửa:** tự tìm mọi workflow con được gọi (kể cả lồng nhau), đổi checkout của chúng về repo nguồn (giữ nguyên `on: workflow_call`) và ghi cùng vào `.github/workflows/` của repo trung gian. Workflow chỉ để gọi (workflow_call) không còn bị chọn làm workflow chính; điểm chọn tính cả workflow con.
- **File đổi:** `sync-fix.js`, `assets/index-fix28.js` (thay `index-fix27.js`), `index.html`.
- **Chưa kiểm tra:** chưa chạy với repo thật; mới thử hàm đổi checkout cho workflow con. Repo gọi nhiều workflow con (Windows/Linux/Mac…) sẽ chạy hết như repo thiết kế, có thể tốn thời gian và lỗi ở nền tảng không cần.

## v27 (16/12/2026)
- **Lỗi:** Build bằng link báo `Workflow does not have 'workflow_dispatch' trigger`.
- **Nguyên nhân (nhiều khả năng):** yml của repo nguồn thụt lề 4 khoảng trắng; app chèn `repository/ref` thụt lề 2 nên yml bị hỏng, GitHub coi như không có trigger nào.
- **Sửa:** chèn `repository/ref` theo đúng thụt lề của file gốc. Nếu workflow của repo vẫn không chạy được thì app tự ghi lại bằng mẫu của app rồi build tiếp (có thông báo).
- **File đổi:** `sync-fix.js`, `assets/index-fix27.js` (thay `index-fix26.js`), `index.html`.
- **Chưa kiểm tra:** chưa có yml thật của repo bị lỗi để thử; mới thử với yml mẫu thụt lề 4. Gồm cả sửa của v26 (Tải tự giải nén ra .apk).

## v26 (16/12/2026)
- **Lỗi:** file `app-debug.zip` tải về không giải nén được trong Files ("Thông báo không hợp lệ"); có file chỉ 1 KB (không phải zip thật).
- **Nguyên nhân:** từ v22 nút "Tải" mở link trực tiếp / trang github.com, Safari có thể lưu nhầm trang chứ không phải file zip thật; ngoài ra Files của iPhone hay lỗi với zip artifact.
- **Sửa:** quay lại tải bằng token, rồi app tự giải nén trong trình duyệt. Artifact có đúng 1 file (.apk / .ipa / .deb / .dylib) thì lưu thẳng file đó (vd `app-debug.apk`); nhiều file thì vẫn lưu .zip.
- **File đổi:** `assets/index-fix26.js` (thay `index-fix25.js`), `index.html`.
- **Chưa kiểm tra:** chưa thử trên iPhone thật. File lớn có thể tải chậm hơn bản v22.

## v25 (16/12/2026)
- **Lỗi:** sau v24 build vẫn báo `Build xong nhưng không thấy .deb / .ipa`.
- **Nguyên nhân:** workflow nằm sẵn trong repo của bạn vẫn là bản mẫu cũ (còn lỗi `ls`); app chỉ thay mẫu cũ khi nhận ra, mà v24 không đổi dấu nhận biết.
- **Sửa:** đổi dấu nhận biết mẫu `# bt16` thành `# bt25` (cả `index-fix25.js` và `sync-fix.js`). Bấm "Bắt đầu build" sẽ hỏi thay workflow cũ bằng mẫu mới trước khi build. "Build bằng link" luôn ghi workflow mới nên không cần bước này.
- **File đổi:** `assets/index-fix25.js` (thay `index-fix24.js`), `sync-fix.js`, `index.html`.
- **Chưa kiểm tra:** chưa chạy trên GitHub thật.

## v24 (16/12/2026)
- **Lỗi:** Theos build ra .deb (352 KB) nhưng step vẫn đỏ: `Build xong nhưng không thấy .deb / .ipa`.
- **Nguyên nhân:** `ls *.deb *.ipa` trả mã lỗi khi một trong hai mẫu không có file (tweak chỉ có .deb, không có .ipa) nên bị coi là không có gì.
- **Sửa:** chỉ báo lỗi khi cả .deb lẫn .ipa đều không có.
- **File đổi:** `assets/index-fix24.js` (thay `index-fix23.js`), `index.html`.
- **Chưa kiểm tra:** đã thử logic shell với thư mục giả, chưa chạy trên GitHub thật.

## v23 (16/12/2026)
- **Yêu cầu:** tweak không jailbreak (vd MyCodeFlowNet) cần file .dylib riêng để tiêm vào IPA game.
- **Sửa:** mẫu workflow Theos copy mọi `.dylib` trong `.theos/_` ra `out/` và upload thành thành phẩm `dylib` (ngoài `.deb`).
- **Ghi chú:** repo có workflow rỗng `c-cpp.yml` (chạy `./configure`) thì bị bỏ qua, dùng mẫu của app.
- **File đổi:** `assets/index-fix23.js` (thay `index-fix22.js`), `index.html`.
- **Chưa kiểm tra:** chưa chạy trên GitHub thật.

## v22 (16/12/2026)
- **Góp ý:** tải thành phẩm quá lâu (app tải cả file 53 MB vào bộ nhớ rồi mới lưu).
- **Sửa:** nút "Tải" xin GitHub link tải trực tiếp (chỉ lấy đầu phản hồi rồi huỷ) và để Safari tải thẳng. Không lấy được thì mở link `github.com/<repo>/actions/runs/<run>/artifacts/<id>` (cần đã đăng nhập GitHub trên trình duyệt).
- **File đổi:** `assets/index-fix22.js` (thay `index-fix21.js`), `index.html`.
- **Chưa kiểm tra:** chưa thử trên iPhone thật; chưa chắc GitHub cho đọc link chuyển hướng từ trình duyệt (CORS), nếu không được sẽ tự dùng link github.com.

## v21 (16/12/2026)
- **Lỗi:** "Build bằng link" vẫn quét và cài Theos dù repo nguồn có yml riêng.
- **Nguyên nhân:** chỉ dùng mẫu workflow của app (đổi chỗ checkout), không đọc `.github/workflows` của repo nguồn.
- **Sửa:** kiểu "Tự động" đọc workflow của repo nguồn, chọn cái có lệnh build (xcodebuild/theos/gradle/.ipa/.apk/.deb), đổi `on:` thành chạy tay và trỏ mọi `actions/checkout` về repo nguồn (macos-11..14 đổi thành macos-15). Repo không có yml build thì dùng mẫu của app. Chọn Theos/IPA/APK thì vẫn dùng mẫu của app.
- **File đổi:** `sync-fix.js`, `assets/index-fix21.js` (thay `index-fix20.js`), `index.html`.
- **Chưa kiểm tra:** mới thử hàm chuyển yml với dữ liệu mẫu, chưa chạy trên GitHub thật. Input của workflow_dispatch trong yml gốc bị bỏ (chạy không input).

## v20 (16/12/2026)
- **Sửa:** đổi tên tab "Link" và tiêu đề thành "Build bằng link".
- **File đổi:** `assets/index-fix20.js`, `sync-fix.js`, `index.html`, `HUONG-DAN.txt`.

## v19 (16/12/2026)
- **Góp ý:** nút nổi "Build từ link" xấu.
- **Sửa:** bỏ nút nổi, thêm tab thứ 4 "Link" cùng kiểu 3 tab kia (4 cột đều nhau); gửi build xong tự mở tab Build.
- **File đổi:** `sync-fix.js`, `assets/index-fix19.js`, `index.html`, `HUONG-DAN.txt`.
- **Chưa kiểm tra:** đã xem giao diện bằng trình duyệt giả lập cỡ iPhone, chưa thử trên máy thật.

## v18 (16/12/2026)
- **Tính năng mới:** nút "Build từ link" — dán link repo GitHub công khai để build.
- **Cách làm:** ghi `link-build.yml` vào repo `buildtram-link` (công khai) của bạn, workflow checkout mã nguồn từ link.
- **File đổi:** `sync-fix.js`, `assets/index-fix18.js`, `index.html`, `HUONG-DAN.txt`.
- **Chưa kiểm tra:** mới chạy thử với GitHub giả lập.

## v17 (16/12/2026)
- **Lỗi:** đẩy source bị GitHub chặn `secondary rate limit`.
- **Nguyên nhân:** mỗi file 1 request tạo blob, chạy 5 luồng cùng lúc.
- **Sửa:** file chữ gửi chung trong 1 request tạo tree; file nhị phân đẩy lần lượt, cách 1 giây, bị chặn thì chờ rồi thử lại.
- **File đổi:** `assets/index-fix17.js`, `index.html`, `HUONG-DAN.txt`.
- **Chưa kiểm tra:** mới chạy thử với GitHub giả lập.

## v16 (16/12/2026)
- **Yêu cầu:** Theos phải ra được cả .ipa, không chỉ .deb.
- **Sửa:** project Theos có app (.app) mà Makefile chưa tự tạo .ipa thì workflow tự đóng gói từ `.theos/_`. Tweak không có app thì cảnh báo và chỉ ra .deb.
- **File đổi:** `assets/index-fix16.js`, `sync-fix.js`, `index.html`, `HUONG-DAN.txt`.
- **Chưa kiểm tra:** mới thử đoạn đóng gói với thư mục giả, chưa build Theos thật trên GitHub.

## v15 (16/12/2026)
- **Lỗi:** build #8 "Smart Build" fail ở bước quét: `Không nhận ra loại project`, target = `ipa`. Ô log trống.
- **Nguyên nhân:** chưa rõ repo đang có file gì. Đã thấy 2 lỗi trong app: chọn `ipa` thì bỏ qua project Theos; ô log lấy nhầm job bị bỏ qua.
- **Sửa:** target không khớp thì build theo loại tìm được; nếu vẫn không thấy thì liệt kê file trong repo; lấy log từ job lỗi; tự đề nghị cập nhật workflow "Smart Build" bản cũ.
- **File đổi:** `assets/index-fix15.js`, `sync-fix.js`, `index.html`, `HUONG-DAN.txt`.
- **Chưa kiểm tra:** chưa chạy trên GitHub thật.

## v14 (16/12/2026)
- **Lỗi:** build #7 "Xcode IPA Build" fail: `Không thấy .xcworkspace/.xcodeproj trong repo`.
- **Nguyên nhân:** bấm "Bắt đầu build" vẫn chạy workflow mẫu cũ còn trong repo.
- **Sửa:** phát hiện mẫu cũ thì hỏi rồi thay bằng mẫu "Tự động" trước khi build; không lấy được log thì hiện annotations.
- **File đổi:** `assets/index-fix14.js` (thay `index-fix13.js`), `sync-fix.js` (thêm `__zold`), `index.html`, `HUONG-DAN.txt`.
- **Chưa kiểm tra:** chưa chạy thử trên GitHub thật (mới kiểm tra cú pháp và hàm nhận diện).

## Các bản trước (chép từ HUONG-DAN.txt)

### v2
- Zip / thư mục có thư mục gốc: tự bỏ thư mục gốc, .github và Makefile về đúng chỗ.
- Tự lọc __MACOSX, .DS_Store, ._*.
- Đẩy source xong tự nạp lại workflow và chọn .yml của source.
- .yml không có workflow_dispatch: tự theo dõi run do đẩy code (on: push).
- Chỉ theo dõi run của đúng workflow vừa chọn.
- File zip không giải nén được thì báo rõ, không bỏ qua im lặng.
- Source không có workflow thì giữ lại zaka-build.yml.
- Manifest dùng đường dẫn tương đối.


### v3
- Đang có run chạy sẵn (vd do on: push) thì không gửi thêm lệnh build, chỉ theo dõi run đó.
- Khi theo dõi, ưu tiên run đang chạy, bỏ qua run đã huỷ.


### v4
- Mẫu workflow đổi macos-14 sang macos-15 (GitHub đã gỡ macos-14 từ 02/11/2026, job bị huỷ ngay với lỗi "configuration not supported").


### v5
- Tab Build: nút "Xoá lịch sử" (xoá mọi build đã xong trên nhánh đang chọn) và dấu ✕ để xoá từng build.


### v6
- Mẫu workflow: sửa lỗi bước Build thoát ngay ở 0 giây khi repo không có .xcworkspace (pipefail + ls).


### v7
- Trạng thái build cập nhật thật: bỏ cache của GitHub API, làm mới mỗi 6 giây và ngay khi quay lại app.
- Danh sách lịch sử tự cập nhật theo run đang theo dõi.
- Chỉ bỏ qua lệnh build khi có run vừa tạo dưới 2 phút, run xếp hàng lâu hơn thì vẫn gửi build mới.
- Thêm nút Huỷ build khi đang chạy hoặc xếp hàng.


### v8
- Tab Source: công tắc "Tự tạo repo mới cho dự án" (mặc định bật). Tên repo tự lấy từ project.yml, Makefile (Theos), .xcodeproj hoặc tên zip/thư mục. Trùng tên repo có sẵn thì đẩy vào repo đó. Chọn private/public ngay tại đó.


### v9
- Mẫu workflow "Tự động" tự QUÉT source rồi chọn cách build (cả khi file nằm trong thư mục con):
    Makefile có Theos        → .deb (Theos, rootless / rootful theo công tắc)
    project.yml              → tự chạy XcodeGen → .ipa
    .xcodeproj/.xcworkspace  → .ipa
    gradlew / build.gradle   → .apk (Ubuntu, debug đã ký sẵn, cài được ngay)
  Có workflow riêng trong source (.github/workflows) thì app vẫn ưu tiên dùng workflow của bạn.
- Tự chọn scheme của app chính (bỏ qua scheme extension / widget / test).
- IPA: đếm .appex nhúng trong .app, báo lỗi nếu project có extension mà IPA không có cái nào; tên file <TênApp>-unsigned.ipa.
- Thêm lựa chọn "Chỉ Android → .apk" và mẫu workflow APK.
- Nạp zip / thư mục xong hiện thông báo "Phát hiện: ..." cho biết loại project nhận ra.
- Lưu ý: Theos dùng công tắc rootless/rootful trừ khi Makefile tự đặt THEOS_PACKAGE_SCHEME.


### v10
- Tab Kết nối: vuốt repo sang trái để XOÁ repo (hiện nền đỏ, vuốt quá ~90px rồi thả thì hiện hộp xác nhận).
  Xoá là vĩnh viễn, không khôi phục được. Token cần quyền delete_repo
  (classic: tick delete_repo; fine-grained: Administration → Read and write). Thiếu quyền thì app báo rõ.


### v11
- Mẫu Theos: tự ép THEOS về Theos trên runner (Makefile ghi cứng THEOS=/var/mobile/theos sẽ không còn làm hỏng build).
- Makefile tự đóng gói .ipa từ Applications/ (kiểu TrollStore): build rootful để đường dẫn đúng, gom cả .deb lẫn .ipa.
- LƯU Ý: repo đã có workflow cũ (vd "Xcode IPA Build" của bản trước) thì chọn lại workflow ở mục
  "Workflow dùng để build" sau khi bấm "Ghi workflow vào repo", nếu không app vẫn chạy workflow cũ.


### v12
- Mẫu workflow: khi có nhiều Makefile Theos (vd Makefile gốc + prefs/Makefile) thì chọn Makefile ở gốc repo trước, để build đủ tweak + prefs thay vì chỉ build thư mục con.


### v13
- "Ghi workflow vào repo": tự phát hiện và (sau khi xác nhận) xoá workflow MẪU CŨ của app này (Xcode IPA Build / iOS Build / Theos Tweak Build bản cũ) còn nằm trong repo, vì chúng không nhận ra Theos / XcodeGen nên build lỗi.
- Sau khi ghi, chờ GitHub nhận workflow mới (tối đa ~10 giây) rồi tự chọn đúng nó — trước đây app có thể vẫn giữ workflow cũ đang chọn.
- Tiêu đề hiện "v13" để biết đang chạy đúng bản (tránh bị trình duyệt giữ bản cũ).

