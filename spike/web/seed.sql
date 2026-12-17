insert into public.spike_processes (id, entity, department, city, method, base_price, deadline, url) values
  ('SPIKE-0001', 'Entidad de prueba A', 'Antioquia', 'Medellín', 'Mínima cuantía', 25000000, now() + interval '7 days', null),
  ('SPIKE-0002', 'Entidad de prueba B', 'Cundinamarca', 'Bogotá', 'Licitación pública', 480000000, now() + interval '15 days', null);
