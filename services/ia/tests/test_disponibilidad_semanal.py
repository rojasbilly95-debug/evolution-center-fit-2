import unittest

from pydantic import ValidationError

from main import PerfilCliente, Ejercicio, Rutina, comprobar_elegibilidad


class PruebasDisponibilidadSemanal(unittest.TestCase):
    def perfil(self, **cambios):
        datos = dict(
            objetivo="ganar_masa_muscular",
            experiencia="principiante",
            frecuencia_semanal=2,
            minutos_por_sesion=45,
            lugar="mixto",
            equipamiento_casa=["mancuernas"],
            equipamiento_gimnasio=["maquinas"],
        )
        datos.update(cambios)
        return PerfilCliente(**datos)

    def rutina(self):
        return Rutina(
            id=1,
            nombre="Rutina de máquinas",
            objetivo="ganar_masa_muscular",
            nivel="principiante",
            frecuencia_semanal=2,
            duracion_min=45,
            lugar="gimnasio",
            estado="publicada",
            ejercicios=[Ejercicio(
                nombre="Prensa de piernas",
                nivel="principiante",
                lugar="gimnasio",
                equipamiento="maquinas",
            )],
        )

    def test_perfil_historico_sin_dias_se_mantiene(self):
        perfil = self.perfil()
        self.assertIsNone(perfil.disponibilidad_semanal)
        self.assertEqual(comprobar_elegibilidad(perfil, self.rutina()), [])

    def test_no_se_permiten_dias_repetidos(self):
        dias = [
            dict(dia=1, lugar="casa", modalidad="virtual"),
            dict(dia=1, lugar="gimnasio", modalidad="presencial"),
        ]
        with self.assertRaises(ValidationError):
            self.perfil(disponibilidad_semanal=dias)

    def test_la_frecuencia_debe_coincidir(self):
        with self.assertRaises(ValidationError):
            self.perfil(disponibilidad_semanal=[
                dict(dia=1, lugar="casa", modalidad="virtual")
            ])

    def test_virtual_en_gimnasio_es_valido(self):
        perfil = self.perfil(
            lugar="gimnasio",
            disponibilidad_semanal=[
                dict(dia=1, lugar="gimnasio", modalidad="virtual"),
                dict(dia=4, lugar="gimnasio", modalidad="presencial"),
            ],
        )
        self.assertEqual(comprobar_elegibilidad(perfil, self.rutina()), [])

    def test_rutina_de_maquinas_no_es_valida_en_dia_de_casa(self):
        perfil = self.perfil(disponibilidad_semanal=[
            dict(dia=1, lugar="gimnasio", modalidad="presencial"),
            dict(dia=4, lugar="casa", modalidad="virtual"),
        ])
        motivos = comprobar_elegibilidad(perfil, self.rutina())
        self.assertTrue(any("todos los lugares" in motivo for motivo in motivos))


if __name__ == "__main__":
    unittest.main()
