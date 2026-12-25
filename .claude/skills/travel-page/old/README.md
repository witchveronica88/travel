# 옛 방식 페이지 고치기 (이스탄불 · 해남)

`istanbul/index.html`과 `haenam/index.html`은 데이터 · 화면 코드 · 사진이 한 파일에 든 옛 방식이다. 두 여행은 끝났으니 사실이 틀렸거나 사용자가 부탁할 때만 고친다. **새 여행은 이 파일들을 복사하지 않는다**(`../SKILL.md`대로 만든다). 글 규칙은 새 방식과 같다.

## 파일을 볼 때

사진 때문에 파일이 3~5MB라 통째로 열지 않는다. 사진 글자를 지우고 본다.

```
sed -E 's#data:[a-z]+/[a-z+]+;base64,[A-Za-z0-9+/=]+#DATA#g' istanbul/index.html > /tmp/plain.html
```

파이썬으로 고칠 때는 바꿀 글이 한 곳뿐인지 세어 보고 바꾼다. 사진 설명까지 함께 바뀐 적이 있다.

## 데이터

| 이스탄불 | 내용 |
|---|---|
| `day(id, ym, d, 요일, 제목, 부제, [s(...)...])` | 하루 일정 |
| `s(시각, 제목, {move, moveAt, stay, key, q, map, placeId, rel, photos})` | 일정 카드. `move`와 `moveAt`은 카드 위의 이동 글이다 |
| `DEPARTURES` | 날짜별 이동 글 개수와 출발지. 카드 수와 맞춘다 |
| `place({id, g, t, s, star, intro, about, memo, how, rows, caution, lk})` | 장소. `tab:"맛집"`이면 식당 |
| `wishlistRestaurant({…})` · `food({…})` | 식당 · 음식 |
| `tip(…)` · `add({tab:"이동", …})` | 정보 · 이동 |
| `PLACE_SCHEDULE_DATES` | 장소 카드에 보이는 일정 날짜. 일정을 바꾸면 함께 고친다 |
| `RESTAURANT_REGION_GROUPS` | 맛집 동네 묶음 |
| `PLACE_URL` | 이름 → 구글 지도 장소 화면 주소. `gmap(이름)`이 먼저 쓴다 |
| `LOCAL` · `MAP_COORDS` · `MAP_FIX` | 현지 이름, 위치, 지도 이름 |
| `GUIDE_FIRST` | 가이드가 고른 곳. 앞에 나온다 |

해남은 `DAYS` 안에 카드가 있고 `ENTRIES`에 장소 · 식당 · 이동이 있다. 카카오맵 장소 id는 `KAKAO`, 위치는 `PT`(경도, 위도 순서), 정하지 않은 끼니는 `chg`, 승차권은 `tk`다.

## 사진

사진은 문서 맨 끝 `__setImgs([...])` 한 줄에 있고, 앞쪽 코드에는 `data:,번호` 임시 주소만 있다. 그래서 일정이 먼저 뜬다. 앞쪽 코드에 사진을 직접 넣지 않는다.

1. `python3 .claude/skills/travel-page/addphoto.py istanbul 사진.jpg`를 돌리면 사진을 줄여 넣고 쓸 번호(`I[160]`, 해남은 `img:"i40"`)를 알려 준다.
2. 그 번호를 카드에 잇는다.

| 카드 | 넣는 곳 |
|---|---|
| 이스탄불 `place` | `PHOTOS`에 `"id":I[160],`, `PHOTO_ALTS`에 `"id":"설명",` |
| 이스탄불 `wishlistRestaurant` · `food` | 카드 끝에 `,photo:{src:I[160],alt:"설명"}` |
| 이스탄불 `s(...)` | `photos:[{src:I[160],alt:"설명"}],` |
| 해남 | 카드에 `img:"i40"`. 일정 카드에도 따로 넣는다. 사진이 필요 없으면 `noPhoto:1` |

3. `photo-credits.md`에 파일 이름, 작가, 라이선스를 적는다.

`I`와 `__setImgs`의 기존 칸은 지우거나 순서를 바꾸지 않는다. 다른 카드의 사진이 뒤바뀐다. 사진을 뺄 때는 카드와의 연결만 지운다.

## 점검

- `node .claude/skills/travel-page/check.js istanbul` (또는 `haenam`)이 이 폴더의 점검을 부른다. 경고 0개여야 올린다.
- 이스탄불은 `audit.js`도 함께 돌아 시각, 날짜 표시, 카드 서식을 본다. 하루만 보려면 `check.js istanbul d1028`.
- 일정을 바꾼 날은 처음부터 다시 읽는다. 시각과 날짜 표시를 손으로 맞춘 파일이라 옛 내용이 남기 쉽다.

## 새 방식으로 옮길 때

`convert.js`가 데이터와 사진을 새 방식(`trip.js` · `cards.js` · `photos/`)으로 옮긴다. 접힌 화면이 옛 페이지와 같은 것까지 확인한 초안이다. 옮긴 뒤 사진 출처, 장소 위치, `check.js`의 경고를 채워야 한다. 사용자가 부탁할 때만 한다.
