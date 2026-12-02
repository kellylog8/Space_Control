# 외부 자료 출처

## 3D 모델

### Bridge

| 항목 | 내용 |
| --- | --- |
| 제목 | Bridge |
| 제작자 | [Maxim Samsonkin](https://sketchfab.com/Maximus159) |
| 원본 | https://sketchfab.com/3d-models/bridge-346220b3831141a19bd8911bdbb823f4 |
| 라이선스 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 원본 파일 | `web/public/models/bridge.glb` (수정하지 않음) |
| 수정한 파일 | `web/public/models/bridge.optimized.glb` |
| 사용한 곳 | Cesium 지도의 반포대교 위치 |

**변경한 내용** (`web/scripts/optimize-model.mjs`로 처리)
- 모델의 바닥 중앙을 원점으로 이동
- 쓰이지 않는 UV 좌표 제거, 중복 정점 합치기
- 메시 13개를 1개로 합치기
- 정점 좌표 양자화와 meshopt 압축(`EXT_meshopt_compression`)

지도에서는 실제 다리에 맞춰 회전하고 확대해서 표시한다(`web/src/config/map.ts`).
반포대교를 본뜬 모델이 아니라 일반 교량 모델이므로 실제 모양과는 다르다.

**표시 문구** (화면이나 발표 자료에 쓸 때)

> "Bridge" by Maxim Samsonkin, licensed under CC BY 4.0. Modified (optimized and recentered).
