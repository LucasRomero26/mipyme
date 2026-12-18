-- Town coordinates from MinSalud's Divipola, so the results map can place every town's bubble. Towns Divipola does
-- not list keep their figures without coordinates, and towns with no awarded process yet have no median.

alter table public.town_indicators
  add column latitude numeric,
  add column longitude numeric,
  alter column median_bidders drop not null;
