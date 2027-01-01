-- 0012 적용 후 Supabase SQL Editor에서 실행합니다. 여러 번 실행해도 됩니다.
-- 0012를 다시 실행했다면 이 파일도 다시 실행해 주세요.
-- Claude 측정의 예상 비용을 늘어난 응답 한도(8,000토큰)와 검색 결과 토큰에 맞춥니다.
-- 실제 비용은 지금처럼 응답에 보고된 토큰과 검색 횟수로 기록합니다.
begin;

-- Providers without their own estimate keep the 2,400-token assumption.
create or replace function public.geo_estimate(p_price jsonb) returns numeric
language sql immutable strict set search_path='' as $$
  select case when (p_price->>'input_per_million')::numeric>=0 and (p_price->>'output_per_million')::numeric>=0 and (p_price->>'web_search')::numeric>=0
    then round(((p_price->>'input_per_million')::numeric*coalesce((p_price->>'estimate_input_tokens')::numeric,2400)
      +(p_price->>'output_per_million')::numeric*coalesce((p_price->>'estimate_output_tokens')::numeric,2400))/1000000
      +(p_price->>'web_search')::numeric*5,6) end
$$;
revoke all on function public.geo_estimate(jsonb) from public,anon,authenticated;
grant execute on function public.geo_estimate(jsonb) to service_role;

-- 검색 1회에 입력 약 6,000토큰(공식 문서 예시) × 최대 5회, 출력은 요청 한도 전체.
-- 이미 저장된 단가와 직접 바꾼 예상 토큰 값은 덮어쓰지 않습니다.
update public.geo_settings
  set value=jsonb_set(value,'{anthropic}','{"estimate_input_tokens":30000,"estimate_output_tokens":8000}'::jsonb||(value->'anthropic'))
  where key='pricing' and jsonb_typeof(value->'anthropic')='object';

commit;
